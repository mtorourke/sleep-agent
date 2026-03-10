#Imports MLFlow, os, and uses PythonModel which is a base class from MLFlow - MLFlow will see this, then package the code accordingly.
import mlflow
import os
from mlflow.pyfunc import PythonModel
from mlflow.models import infer_signature
import pandas as pd


#Tells MLFlow to log everything to my Databricks workspace
mlflow.set_tracking_uri("databricks")
mlflow.set_experiment("/Users/mitchell.t.orourke@gmail.com/sleep-agent")

#My agent - packaged as a class instead of loose functions. MLFlow will serialize, store, and run it on a server.
class SleepAgent(PythonModel):

    #Set up - imports are inside function bc MLFlow needs imports to load at runtime (when called)
    #Imports Workspace Client, OpenAI, and auths/calls Meta LLama
    def load_context(self, context):
        from databricks.sdk import WorkspaceClient
        from openai import OpenAI
        self.w = WorkspaceClient()
        self.warehouse_id = "55e762a6935131e9"
        self.client = OpenAI(
            api_key=os.environ["DATABRICKS_TOKEN"],
            base_url=f"{os.environ['DATABRICKS_HOST']}/serving-endpoints"
        )

    # Establishes function to query my sleep data, calls Workspace to query sleep data and return it into columns & rows
    def query_sleep_data(self, sql):
        result = self.w.statement_execution.execute_statement(
            warehouse_id=self.warehouse_id,
            statement=sql,
            wait_timeout="45s"
        )
        if result.manifest is None:
            return [], []
        columns = [col.name for col in result.manifest.schema.columns]
        rows = result.result.data_array
        return columns, rows

    #Queries data and returns schema using DESCRIBE function in sql
    def get_schema(self):
        _, rows = self.query_sleep_data("DESCRIBE my_complete_sleep_data")
        return "\n".join([f"- {row[0]} ({row[1]})" for row in rows])

    #Acts as Ask_agent function - passes the self Workspace, historical context, and model_input (question)
    def predict(self, context, model_input):
        question = model_input["question"].iloc[0]
        schema = self.get_schema()

        sql_response = self.client.chat.completions.create(
            model="databricks-meta-llama-3-3-70b-instruct",
            messages=[
                {"role": "system", "content": f"""You are a SQL expert. Given a user's question about their sleep data, write a SQL query to answer it.

                The table is called my_complete_sleep_data with these columns: {schema}

                Rules:
                - Return ONLY the SQL query, nothing else
                - No markdown, no explanation, just SQL
                - Use backticks around column names with spaces
                - Limit results to 50 rows max
                - The `Sleep Quality` column is a string like '93%'. To average it, use: AVG(CAST(REPLACE(`Sleep Quality`, '%', '') AS DOUBLE))
                - The City column uses local city names, e.g. 'København' not 'Copenhagen'
                - Databricks SQL does not support TIME. Use HOUR() and MINUTE()
                - Do not wrap SQL in markdown code fences
                - Return exactly ONE SQL query
                - For date arithmetic use column >= '2026-02-01' style filters
                - Only filter by date if the question mentions a time period
                - When ranking cities, include night count. Exclude cities with fewer than 10 nights."""},
                {"role": "user", "content": question}
            ]
        )

        sql_query = sql_response.choices[0].message.content.strip()
        sql_query = sql_query.replace("```sql", "").replace("```", "").strip()

        columns, rows = self.query_sleep_data(sql_query)

        if not rows:
            return {"answer": "No data found for that question."}

        result_text = " | ".join(columns) + "\n"
        for row in rows:
            result_text += " | ".join([str(val) for val in row]) + "\n"

        answer_response = self.client.chat.completions.create(
            model="databricks-meta-llama-3-3-70b-instruct",
            messages=[
                {"role": "system", "content": """You are a sleep coach analyzing the user's real sleep data. Give specific, data-driven answers. Reference actual numbers from the data. Keep responses concise and actionable."""},
                {"role": "user", "content": f"""My question: {question}

                SQL: {sql_query}
                Results: {result_text}

                Please interpret these results and answer my question."""}
            ]
        )

        return {"answer": answer_response.choices[0].message.content}

# Log the model
input_example = pd.DataFrame({"question": ["How did I sleep last night?"]})
output_example = {"answer": "You slept 7.2 hours with 89% sleep quality."}
signature = infer_signature(input_example, output_example)
with mlflow.start_run(run_name="sleep-agent-deploy"):
    mlflow.pyfunc.log_model(
        artifact_path="sleep-agent",
        python_model=SleepAgent(),
        registered_model_name="workspace.default.sleep_agent",
        pip_requirements=["databricks-sdk", "openai"],
        signature=signature,
        input_example=input_example
    )
    print("Model logged and registered")