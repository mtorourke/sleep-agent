from databricks.sdk import WorkspaceClient

w = WorkspaceClient()
print("Connected to:", w.config.host)

result = w.statement_execution.execute_statement(
    warehouse_id="55e762a6935131e9",
    statement="SELECT * FROM my_complete_sleep_data LIMIT 5"
)

columns = [col.name for col in result.manifest.schema.columns]
print("Columns:", columns)

for row in result.result.data_array:
    print(row)