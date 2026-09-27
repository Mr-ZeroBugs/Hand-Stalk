import os
import json
import shutil
import sys
import types
import tensorflow as tf
from config import MODELS_DIR, WEB_MODEL_DIR, ACTIONS


def _extract_dtype(value):
    if isinstance(value, dict):
        if value.get("class_name") == "DTypePolicy":
            return value.get("config", {}).get("name", "float32")
        if "name" in value:
            return value["name"]
    return value


def _normalize_layer_config(layer):
    if not isinstance(layer, dict):
        return

    config = layer.get("config")
    if not isinstance(config, dict):
        return

    if isinstance(config.get("dtype"), dict):
        config["dtype"] = _extract_dtype(config["dtype"])

    if layer.get("class_name") == "InputLayer":
        # TF.js layers format accepts batchInputShape OR inputShape, never both.
        # Keras 3 writes batch_shape/batchInputShape, so we normalise to inputShape.
        batch_input_shape = config.pop("batchInputShape", None) or config.pop("batch_shape", None)
        if not config.get("inputShape") and batch_input_shape:
            config["inputShape"] = batch_input_shape[1:]

    for nested_layers in config.get("layers", []):
        _normalize_layer_config(nested_layers)


def normalize_keras3_model_json(model_json):
    """Fix Keras 3 export quirks so TensorFlow.js can load the model."""
    topology = model_json.get("modelTopology", {})
    model_config = topology.get("model_config", {})
    config = model_config.get("config", {})

    if isinstance(config.get("dtype"), dict):
        config["dtype"] = _extract_dtype(config["dtype"])

    for layer in config.get("layers", []):
        _normalize_layer_config(layer)

    return model_json


def convert():
    # tensorflowjs imports TF-Decision-Forests globally, even for plain Keras
    # layer conversion. This LSTM pipeline does not need TF-DF, and the TF-DF
    # wheel is often version-locked to a different TensorFlow build on macOS.
    sys.modules.setdefault("tensorflow_decision_forests", types.ModuleType("tensorflow_decision_forests"))
    from tensorflowjs.converters.keras_h5_conversion import save_keras_model

    model_path = MODELS_DIR / 'gesture_lstm.keras'
    target_dir = WEB_MODEL_DIR
    labels_path = MODELS_DIR / 'labels.json'
    metadata_path = MODELS_DIR / 'capture_metadata.json'
    
    if not os.path.exists(model_path):
        print(f"Error: Model not found at {model_path}. Train the model first.")
        return 1
        
    print(f"Loading Keras model from {model_path}...")
    model = tf.keras.models.load_model(model_path)
    
    print(f"Converting to TensorFlow.js layers format and saving to {target_dir}...")
    os.makedirs(target_dir, exist_ok=True)
    
    save_keras_model(model, target_dir)

    # Keras 3 writes `batch_shape` for InputLayer, while the TF.js loader used
    # by the web app expects the older `batchInputShape` or `inputShape` fields.
    model_json_path = target_dir / 'model.json'
    with open(model_json_path, 'r', encoding='utf-8') as f:
        model_json = json.load(f)

    model_json = normalize_keras3_model_json(model_json)

    with open(model_json_path, 'w', encoding='utf-8') as f:
        json.dump(model_json, f, ensure_ascii=False)

    if labels_path.exists():
        shutil.copyfile(labels_path, target_dir / 'labels.json')
    else:
        with open(target_dir / 'labels.json', 'w', encoding='utf-8') as f:
            json.dump([str(action) for action in ACTIONS], f, ensure_ascii=False, indent=2)

    if metadata_path.exists():
        shutil.copyfile(metadata_path, target_dir / 'capture_metadata.json')
    elif (target_dir / 'capture_metadata.json').exists():
        # Never leave an old protocol marker beside newly converted weights.
        (target_dir / 'capture_metadata.json').unlink()

    print("Conversion complete!")
    print(f"Files saved in: {target_dir}")
    print("You should see 'model.json', 'labels.json', and one or more '.bin' weight files.")
    return 0


if __name__ == '__main__':
    raise SystemExit(convert())
