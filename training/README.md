# SignTalk Gesture Training Pipeline

This folder contains Python scripts to record training data from your webcam, train an LSTM neural network to recognize sign language gestures, and convert it to a format that runs inside your browser using TensorFlow.js.

## Prerequisites

You need **Python 3.8+** installed on your computer.

### Step 1: Install Dependencies

Open your terminal or command prompt in this directory (`training/`) and run:

```bash
pip install -r requirements.txt
```

*Note: If you have issues installing `tensorflowjs`, try installing it in a virtual environment (`python -m venv venv`).*

## How to Train Your Gesture AI

### 1. Collect Data

Run the collection script to record hand gestures from your webcam:

```bash
python collect_data.py
```

- The script will guide you class-by-class.
- For each class (e.g. `hurt`, `medicine`), it will prompt you to perform the gesture.
- It records 30 frames (~1 second) for each sample. 
- There is no fixed sample count that guarantees reliable recognition. Collect
  examples from several people and sessions, then evaluate on contributors who
  were held out from training.
- Press `q` to quit anytime. You can resume data collection later, and it will skip already recorded samples.

### 2. Train the Model

Once data collection is complete, run the training script:

```bash
python train_model.py
```

- This script loads the saved data from `data/`.
- It partitions original recordings before augmenting only the training split.
  Missing-hand zero padding is preserved.
- It trains a lightweight LSTM model using Keras.
- The best model will be saved as `training/models/gesture_lstm.keras`.
- The class order will be saved as `training/models/labels.json`.
- Per-class original clip counts, evaluation split and epoch progress are
  published to `client/public/models/gesture_lstm/training_progress.json` for
  the Training page. The page counts original clips; augmentation does not
  inflate the displayed "ฝึก" number.

If your samples were created by the web UI, click `ส่งออก dataset` on `/training`, then put the downloaded file at `training/data/dataset.json`. The page collects and can submit recordings to a configured central database, but it does not train or publish a model in the browser.

The web collector now records one *complete* sign from the meaningful start of
motion until the contributor presses “จบท่า”. The contributor reviews a landmark
replay before keeping it. Each `segmented-30-v3` sample retains timed source
frames (6–120 observations, 0.5–12 seconds) and derives a 30 × 126 tensor by
time-uniform resampling that keeps the first and last frames. There is no
automatic stop at frame 30. The original landmark coordinates are retained for
future feature engineering; the current tensor remains wrist-relative.
Local drafts now use browser IndexedDB so full source clips do not exhaust the
small `localStorage` quota; existing localStorage drafts are migrated on first
load. Contributors should still export JSON backups before clearing site data.

The trainer refuses to mix capture protocols. By default, a dataset with
contributor IDs is evaluated with contributor-held-out splits. If a pilot only
contains one contributor, choose the weaker recording-held-out measure
explicitly with `SIGNTALK_EVALUATION_SPLIT=recordings`; the Training page reports
that limitation and the number of original clips in each split. The split still
happens before augmentation. A newly trained model carries
`capture_metadata.json`: the live classifier resamples the ongoing sign for a
`segmented-30-v3` model, while existing models without metadata keep their
legacy fixed-window input. A new capture pipeline alone does **not** improve
the existing deployed weights. Evaluate a candidate on held-out contributors
before replacing them. In live translation, predictions remain previews until
the signer confirms or the hands leave the view for 300 ms; only then does one
word enter the chat. This is a conservative segmentation gate, not continuous
sentence-level sign recognition.

When fitting a candidate on every available original clip, set
`SIGNTALK_EVALUATION_SPLIT=all-data`. This mode augments only the training
examples and does not reserve validation or test clips, so it reports no
independent accuracy and does not use validation-based early stopping. Use it
for a final fit after evaluation decisions are frozen; evaluate on fresh,
labelled recordings from people and sessions that were not used for training.

### Shared collection on Vercel

Supabase can supply the persistent PostgreSQL database; you do not need to
install PostgreSQL yourself. From the repository root, run the guided setup:

```bash
bash script/setup-supabase-vercel.sh
```

It walks through creating a Supabase project, running the SQL in Supabase's SQL
Editor, copying the **Transaction pooler** connection URI, configuring
`DATABASE_URL`, `SIGNTALK_TRAINING_INVITES`, and
`SIGNTALK_TRAINING_ADMIN_TOKEN` as server-only Vercel environment variables,
and checking the new deployment. The wizard writes local values to ignored
`.env.local`; never put passwords or tokens in Git or public `VITE_` variables.
The SQL enables row-level security with no public policies, so browser users
cannot bypass the site's invite-gated Express API through Supabase's Data API.
Account creation, the SQL editor, and the Vercel deployment require your own
account access; the script does not provision them automatically.
After setup, `node script/check-training-db.mjs` checks the local connection,
table shape, and RLS without changing data. After two people have uploaded,
`node script/check-training-contributions.mjs https://<site>` checks that two
distinct contributors are visible to the admin API. These checks do not
approve samples or train a model.

The shared contribution workflow needs a persistent PostgreSQL `DATABASE_URL` and the
`training_samples` table. Apply `migrations/0001_training_samples.sql` when setting
up a fresh database, then apply the additive
`migrations/0002_training_source_frames.sql` **before deploying this code**.
Existing installations that already ran 0001 only need 0002. Do not run a broad
schema push against a production database without reviewing its proposed changes.
Run `node script/check-training-db.mjs` to verify the required column and RLS.
Set `SIGNTALK_TRAINING_INVITES` to a JSON object of
distinct, long random invite codes mapped to stable contributor IDs, for example
`{"a-unique-secret-at-least-16-characters":"signer-01"}`. Keep codes private and use
one code per person. The browser does not save the invite code.

The `/training` page collects locally; each friend must check the consent box and press
“ส่งตัวอย่างใหม่” to upload. Uploaded samples start as `pending`. An admin with
`SIGNTALK_TRAINING_ADMIN_TOKEN` can list and review them using:

```bash
curl -H 'x-training-admin-token: <admin-token>' 'https://<site>/api/training/admin/contributions?status=pending'
curl -X PATCH -H 'Content-Type: application/json' -H 'x-training-admin-token: <admin-token>' -d '{"status":"approved"}' 'https://<site>/api/training/admin/contributions/<sample-id>'
```

After review, download approved examples in pages into a new, non-existing output file:

```bash
node script/export-approved-training.mjs https://<site> training/data/reviewed-dataset.json
```

Set `SIGNTALK_DATASET_FILE=training/data/reviewed-dataset.json` before running
`train_from_json.py`. With contributor IDs, the script
holds out entire people for validation and test. Do not combine reviewed records with
legacy records lacking contributor IDs; the script rejects mixed identity metadata.
The trainer also rejects mixed capture protocols. At least three contributors
are required for a signer-held-out split; two people are sufficient only for an
initial upload/review/export transport test.
The export command defaults to `segmented-30-v3`. To export previously collected
recordings separately, set `SIGNTALK_CAPTURE_PROTOCOL=fresh-30-v2` (or
`legacy-unknown`) and choose a different output file.
Training runs on a separate machine, not inside a Vercel Function. Promote a candidate
model to the live site only after checking its independent test results.

Use:

```bash
python train_from_json.py
```

### 3. Convert Model to TensorFlow.js

To run the model on-device in the web app, convert it into the TF.js format:

```bash
python convert_model.py
```

- This script converts the Keras model.
- It automatically saves the output (`model.json` and weight files) to:
  `client/public/models/gesture_lstm/`
- It also copies `labels.json` so the web app uses the exact class order the model was trained with.
- Once converted, you can run the web app and switch to **On-Device AI** mode to test it.
