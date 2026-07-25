import json
import os
import glob
import subprocess
import sys

def main():
    data_dir = os.path.join(os.path.dirname(__file__), "data")
    
    # Find all signtalk_training_data_*.json files
    json_files = glob.glob(os.path.join(data_dir, "signtalk_training_data_*.json"))
    
    if not json_files:
        print("No training data files found in training/data/")
        return
        
    print(f"Found {len(json_files)} training data files:")
    for path in json_files:
        print(f" - {os.path.basename(path)} ({os.path.getsize(path)} bytes)")
        
    merged_samples = []
    seen_timestamps = set()
    all_classes = set()
    
    # Merge and deduplicate by timestamp
    for path in json_files:
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                
            samples = data.get("samples", [])
            classes = data.get("classes", [])
            all_classes.update(classes)
            
            dup_count = 0
            new_count = 0
            for sample in samples:
                ts = sample.get("timestamp", 0)
                # Fallback to key hashing if timestamp is missing
                key = ts if ts else hash(str(sample.get("landmarks")))
                
                if key in seen_timestamps:
                    dup_count += 1
                else:
                    seen_timestamps.add(key)
                    merged_samples.append(sample)
                    new_count += 1
            print(f"Loaded {os.path.basename(path)}: Added {new_count} unique samples (ignored {dup_count} duplicates)")
        except Exception as e:
            print(f"Error loading {os.path.basename(path)}: {e}")
            
    if not merged_samples:
        print("No samples loaded. Exiting.")
        return
        
    # Write to dataset.json
    dataset = {
        "format": "signtalk-landmarks-v1",
        "sequenceLength": 30,
        "features": 126,
        "classes": sorted(list(all_classes)),
        "samples": merged_samples
    }
    
    dataset_path = os.path.join(data_dir, "dataset.json")
    with open(dataset_path, "w", encoding="utf-8") as f:
        json.dump(dataset, f, ensure_ascii=False, indent=2)
        
    print(f"\nSuccessfully created merged dataset.json at: {dataset_path}")
    print(f" - Total merged samples: {len(merged_samples)}")
    print(f" - Classes count: {len(all_classes)}")
    
    # Trigger model training!
    python_bin = os.path.join(os.path.dirname(__file__), ".venv", "bin", "python")
    if not os.path.exists(python_bin):
        python_bin = "python3" if os.system("which python3 > /dev/null") == 0 else "python"
        
    print(f"\nStarting model training using: {python_bin}")
    
    # Set environment variables for tensorflow logging and adaptive epochs
    os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"
    os.environ["SIGNTALK_EPOCHS"] = "80" # High accuracy target
    
    # Run train_from_json.py
    train_script = os.path.join(os.path.dirname(__file__), "train_from_json.py")
    res = subprocess.run([python_bin, train_script], cwd=os.path.dirname(__file__))
    
    if res.returncode != 0:
        print("[-] Training script failed.")
        return
        
    # Run convert_model.py
    convert_script = os.path.join(os.path.dirname(__file__), "convert_model.py")
    res2 = subprocess.run([python_bin, convert_script], cwd=os.path.dirname(__file__))
    
    if res2.returncode == 0:
        print("\n[+] Successfully trained and converted gesture model to TensorFlow.js.")
    else:
        print("[-] Model conversion failed.")

if __name__ == "__main__":
    main()
