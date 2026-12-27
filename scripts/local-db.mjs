// Local Postgres for development only: PGlite (Postgres compiled to WebAssembly) behind the normal Postgres protocol.
// Data is kept in ./.saasdb between runs. Production uses Azure Database for PostgreSQL.
//   npm run db:local     (leave it running in its own terminal)
//   DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/postgres  and  DATABASE_SSL=false
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = Number(process.env.LOCAL_DB_PORT ?? 5432);
const db = await PGlite.create("./.saasdb");
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 20 });
await server.start();
console.log(`Local database ready on 127.0.0.1:${port} (data in ./.saasdb). Press Ctrl+C to stop.`);
const stop = async () => { await server.stop(); await db.close(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
