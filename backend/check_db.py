import sqlite3
c = sqlite3.connect('ai_assistant.db').cursor()

# Check which users have summaries in page_effects
c.execute("SELECT effect_id, user_id, page_url, substr(effects,1,150) FROM page_effects WHERE user_id='5a018e08-606d-4c8f-a35a-3c737674161e' AND effects LIKE '%summary%' LIMIT 5")
rows = c.fetchall()
print(f"Effects with 'summary' for user1: {len(rows)}")
for r in rows:
    print(r)

# Check the TaskEngine - does it store summaries in a different place?
c.execute("SELECT effect_id, user_id, page_url, substr(effects,1,200) FROM page_effects WHERE user_id='5a018e08-606d-4c8f-a35a-3c737674161e' LIMIT 3")
print("\n--- user1 effects sample ---")
for r in c.fetchall():
    print(r)

# Check if summaries exist for user1 in the summaries table
c.execute("SELECT COUNT(*) FROM summaries WHERE user_id='5a018e08-606d-4c8f-a35a-3c737674161e'")
print(f"\nSummaries table count for user1: {c.fetchone()[0]}")

# Maybe the user ran a summary task that stored it as an effect
c.execute("SELECT DISTINCT task_type FROM summaries")
print(f"\nTask types in summaries: {[r[0] for r in c.fetchall()]}")
