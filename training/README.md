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
- You need to collect **30 samples** per gesture class to get reliable results.
- Press `q` to quit anytime. You can resume data collection later, and it will skip already recorded samples.

### 2. Train the Model

Once data collection is complete, run the training script:

```bash
python train_model.py
```

- This script loads the saved data from `data/`.
- It performs data augmentation (adds noise, shifts coordinates) to make the model robust.
- It trains a lightweight LSTM model using Keras.
- The best model will be saved as `training/models/gesture_lstm.keras`.
- The class order will be saved as `training/models/labels.json`.

If your samples were created by the web UI, click `ส่งออก dataset` on `/training`, then put the downloaded file at `training/data/dataset.json`. The web page only collects and exports data; it does not train the model.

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
