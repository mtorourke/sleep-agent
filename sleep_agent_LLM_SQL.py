import mlflow
import pandas as pd
import os
from openai import OpenAI
from databricks.sdk import WorkspaceClient


w = WorkspaceClient()
con_history = []

WAREHOUSE_ID = "55e762a6935131e9"

def query_sleep_data(sql):
    result = w.statement_execution.execute_statement(
        warehouse_id=WAREHOUSE_ID,
        statement=sql,
        wait_timeout="45s"
    )
    if result.manifest is None:
        print("Query failed or timed out:")
        print(result.status)
        return [], []
    columns = [col.name for col in result.manifest.schema.columns]
    rows = result.result.data_array
    return columns, rows

def get_table_schema():
    _, rows = query_sleep_data("""
        DESCRIBE my_complete_sleep_data
    """)
    return "\n".join([f"- {row[0]} ({row[1]})" for row in rows])

def ask_agent(question):
    schema = get_table_schema()

    client = OpenAI(
        api_key=os.environ["DATABRICKS_TOKEN"],
        base_url=f"{os.environ['DATABRICKS_HOST']}/serving-endpoints"
    )

    # Step 1: Ask the LLM to write a SQL query
    sql_messages = [{"role": "system", "content": f"""You are a SQL expert. Given a user's question about their sleep data, write a SQL query to answer it.

    The table is called my_complete_sleep_data with these columns: {schema}

    Rules:
    - Return ONLY the SQL query, nothing else
    - No markdown, no explanation, just SQL
    - Use backticks around column names with spaces
    - The `Sleep Quality` column is a string like '93%'. To average it, use: AVG(CAST(REPLACE(`Sleep Quality`, '%', '') AS DOUBLE))
    - When comparing cities, use the `City` column
    - Limit results to 50 rows max
    - Databricks SQL does not support the TIME data type. To extract time from a timestamp, use HOUR() and MINUTE() functions
    - Do not wrap SQL in markdown code fences
    - The City column uses local city names, e.g. 'København' not 'Copenhagen', 'Shinjuku City' not 'Tokyo'
    - Bedtimes cross midnight. The `Went to bed` column is a TIMESTAMP. To analyze bedtime, extract the hour directly rather than averaging hours. A useful approach is to count the most common bedtime hours.
    - The most r- Return exactly ONE SQL query. Never return multiple SELECT statements.
    - For date arithmetic, use: column >= '2026-02-01' style filters, not DATE_SUB with INTERVALecent data is from February 2026. If the user asks about 'recent' or 'last 2 weeks', use the most recent available data rather than CURRENT_DATE.
    - Only filter by date if the user's question specifically mentions a time period. Otherwise query all available data.     
    - When ranking cities, always include the number of nights. Exclude cities with fewer than 10 nights of data unless the user specifically asks about them.    """}]

    #add conversation history context so the LLM knows what was asked before
    for past in con_history:
        sql_messages.append({"role": "user", "content": past["question"]})
        sql_messages.append({"role": "assistant", "content": past["sql"]})

    sql_messages.append({"role": "user", "content": question})

    sql_response = client.chat.completions.create(
        model="databricks-meta-llama-3-3-70b-instruct",
        messages= sql_messages)

    sql_query = sql_response.choices[0].message.content.strip()
    sql_query = sql_query.replace("```sql", "").replace("```", "").strip()

    print(f"\nGenerated SQL: {sql_query}\n")

    # Step 2: Run the query
    columns, rows = query_sleep_data(sql_query)

    if not rows:
        return "No data found for that question."

    result_text = " | ".join(columns) + "\n"
    for row in rows:
        result_text += " | ".join([str(val) for val in row]) + "\n"

    # Step 3: Ask the LLM to interpret the results
    answer_messages = [{"role": "system", "content": """You are a sleep coach analyzing the user's real sleep data. Give specific, data-driven answers. Reference actual numbers from the data. Keep responses concise and actionable."""}]

    for past in con_history:
        answer_messages.append({"role": "user", "content": past["question"]})
        answer_messages.append({"role": "assistant", "content": past["answer"]})

    answer_messages.append({"role": "user", "content": f"""My question: {question}
        Here is the SQL query that was run:{sql_query}
        Here are the results: {result_text}
        Please interpret these results and answer my question."""})

    answer_response = client.chat.completions.create(
        model="databricks-meta-llama-3-3-70b-instruct",
        messages=answer_messages
    )

    answer = answer_response.choices[0].message.content

    # Save to history
    con_history.append({
        "question": question,
        "sql": sql_query,
        "answer": answer
    })

    return answer

#Communicate with the agent
print("\nSleep Agent ready. Ask me anything about your sleep.\n")
while True:
    question = input("You: ")
    if question.lower() == "quit":
        break
    print(f"\nAgent: {ask_agent(question)}\n")

