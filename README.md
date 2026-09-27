# Sign Talk

เว็บสนทนาภาษามือภาษาไทยที่แสดงคำแปลและข้อความตอบกลับในหน้าจอแชทเดียวกัน พร้อมหน้าเก็บตัวอย่างท่าทางเพื่อพัฒนาโมเดลต่อ

## Run locally

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and fill in your own server-side values. Never commit `.env.local`.
3. Start the site: `npm run dev`
4. Open `http://localhost:5001/`

## Deploy with Vercel

Import this GitHub repository into Vercel with the repository root as the Root Directory. The project includes `vercel.json` for the static site and API function. Before deploying, add these Environment Variables for Production (and Preview if you intend to use preview deployments):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Supabase Postgres **Transaction pooler** URI (port 6543), with the database password filled in |
| `GEMINI_API_KEY` | Server-side Gemini key required by the API |
| `SIGNTALK_TRAINING_INVITES` | JSON map of private invite codes to stable contributor IDs, e.g. `{"LONG_RANDOM_CODE_1":"signer-01","LONG_RANDOM_CODE_2":"signer-02"}` |
| `SIGNTALK_TRAINING_ADMIN_TOKEN` | A separate private token for reviewing and exporting submissions |

The Supabase schema is in `migrations/0001_training_samples.sql`; run it once in that project's SQL Editor before accepting contributions. Never put database credentials, invite codes, or the admin token in GitHub or variables prefixed `VITE_`.

Contributors use the Training page with their own invite code. Submitted clips are reviewed before export. Model retraining and promotion are separate admin steps; Vercel does not train or store model files permanently. See [training/README.md](training/README.md) for the data workflow.
