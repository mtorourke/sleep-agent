import os
from databricks.sdk import WorkspaceClient
from openai import OpenAI

w = WorkspaceClient()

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

def ask_agent(question):
    # Get summary stats
    _, summary = query_sleep_data("""
        SELECT 
            COUNT(*) as total_nights,
            MIN(`Went to bed`) as earliest,
            MAX(`Went to bed`) as latest,
            AVG(`Time asleep (seconds)`) / 3600 as avg_hours_asleep,
            AVG(`Asleep after (seconds)`) / 60 as avg_minutes_to_fall_asleep
        FROM my_complete_sleep_data
    """)

    # Get recent data
    _, recent = query_sleep_data("""
        SELECT `Went to bed`, `Woke up`, `Sleep Quality`, 
               `Time asleep (seconds)` / 3600 as hours_asleep,
               `Asleep after (seconds)` / 60 as mins_to_sleep,
               `City`, `Movements per hour`
        FROM my_complete_sleep_data
        ORDER BY `Went to bed` DESC
        LIMIT 14
    """)

    context = f"""
SLEEP DATA SUMMARY:
Total nights tracked: {summary[0][0]}
Date range: {summary[0][1]} to {summary[0][2]}
Average hours asleep: {summary[0][3]}
Average minutes to fall asleep: {summary[0][4]}

LAST 14 NIGHTS:
{recent}
"""

    client = OpenAI(
        api_key=os.environ["DATABRICKS_TOKEN"],
        base_url=f"{os.environ['DATABRICKS_HOST']}/serving-endpoints"
    )

    response = client.chat.completions.create(
        model="databricks-meta-llama-3-3-70b-instruct",
        messages=[
            {"role": "system", "content": """You are a clinical sleep specialist analyzing the user's real sleep data.
            Always reference specific numbers from the data.
            Compare the user's metrics against clinical recommendations (7-9 hours for adults, sleep latency under 20 minutes).
            Flag any concerning patterns.
            Give one specific actionable recommendation with each answer."""},
            {"role": "user", "content": f"Here is my sleep data:\n{context}\n\nMy question: {question}"}
        ]
    )

    return response.choices[0].message.content


# Try it out
#question = input("Ask about your sleep: ")
#print("\n" + ask_agent(question))

import mlflow
import pandas as pd

mlflow.set_tracking_uri("databricks")
mlflow.set_experiment("/Users/mitchell.t.orourke@gmail.com/sleep-agent")

questions = [
    "How has my sleep been over the last 2 weeks?",
    "Do I sleep better in Copenhagen or Seattle?",
    "What time do I usually go to bed?",
]

with mlflow.start_run(run_name="detailed-coach-eval"):
    mlflow.log_param("model", "databricks-meta-llama-3-3-70b-instruct")
    mlflow.log_param("system_prompt", """You are a clinical sleep specialist analyzing the user's real sleep data.
            Always reference specific numbers from the data.
            Compare the user's metrics against clinical recommendations (7-9 hours for adults, sleep latency under 20 minutes).
            Flag any concerning patterns.
            Give one specific actionable recommendation with each answer.""")

    answers = []
    for q in questions:
        answer = ask_agent(q)
        answers.append(answer)
        print(f"\nQ: {q}")
        print(f"A: {answer}")

    eval_data = pd.DataFrame({
        "inputs": questions,
        "predictions": answers
    })

    results = mlflow.evaluate(
        data=eval_data,
        predictions="predictions",
        model_type="question-answering",
    )

    print("\nMetrics:")
    print(results.metrics)
    print("\nRun logged to MLflow!")