import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.LOCAL_DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
await client.query("NOTIFY pgrst, 'reload schema'");

const result = await client.query(`
  select
    to_regprocedure('public.create_guild(text,text)') as create_guild,
    to_regclass('public.guilds') as guilds,
    to_regclass('public.attendance_records') as attendance_records
`);

console.log(result.rows[0]);
await client.end();
