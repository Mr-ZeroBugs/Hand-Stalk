import numpy as np
import os
import json
from sklearn.model_selection import train_test_split
from tensorflow.keras.utils import to_categorical
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout
from tensorflow.keras.callbacks import EarlyStopping, ModelCheckpoint
import tensorflow as tf

# Configuration
from config import DATA_PATH, MODELS_DIR, ACTIONS, SEQUENCE_LENGTH, NO_FEATURES


def load_data():
    label_map = {label: num for num, label in enumerate(ACTIONS)}
    sequences, labels = [], []
    
    print("Loading datasets...")
    for action in ACTIONS:
        action_dir = DATA_PATH / action
        if not os.path.exists(action_dir):
            print(f"Warning: Directory for '{action}' does not exist. Run data collection first.")
            continue
            
        files = [f for f in os.listdir(action_dir) if f.endswith('.npy')]
        print(f" - Found {len(files)} samples for action: '{action}'")
        
        for file in files:
            res = np.load(action_dir / file)
            # Ensure the sequence is of correct shape (30, 126)
            if res.shape == (SEQUENCE_LENGTH, NO_FEATURES):
                sequences.append(res)
                labels.append(label_map[action])
            else:
                print(f"   Skipping file {file} due to wrong shape: {res.shape}")
                
    return np.array(sequences), np.array(labels)

def augment_data(X, y):
    """
    Augments the dataset by adding small random noise to coordinates
    and slightly time-stretching sequences.
    """
    print("Performing data augmentation...")
    X_aug, y_aug = [], []
    
    # 1. Original Data
    for i in range(len(X)):
        X_aug.append(X[i])
        y_aug.append(y[i])
        
        # 2. Add Random Noise (±2%)
        noise = np.random.normal(0, 0.02, X[i].shape)
        X_aug.append(X[i] + noise)
        y_aug.append(y[i])
        
        # 3. Simple Jitter/Shift (simulates minor hand shifts)
        shift = np.random.uniform(-0.03, 0.03, (1, NO_FEATURES))
        X_aug.append(X[i] + shift)
        y_aug.append(y[i])
        
    return np.array(X_aug), np.array(y_aug)

def build_model(num_classes):
    model = Sequential([
        LSTM(64, return_sequences=True, activation='tanh', input_shape=(SEQUENCE_LENGTH, NO_FEATURES)),
        Dropout(0.3),
        LSTM(128, return_sequences=False, activation='tanh'),
        Dropout(0.3),
        Dense(64, activation='relu'),
        Dropout(0.2),
        Dense(num_classes, activation='softmax')
    ])
    return model

def train():
    X, y = load_data()
    if len(X) == 0:
        print("Error: No training data found. Collect data first.")
        return 1
    class_counts = np.bincount(y, minlength=len(ACTIONS))
    usable_classes = int(np.sum(class_counts > 0))
    if usable_classes < 2:
        print("Error: Need samples for at least 2 classes before training.")
        return 1
        
    # Data Augmentation
    X, y = augment_data(X, y)
    
    # Convert labels to one-hot encoding
    y = to_categorical(y, num_classes=len(ACTIONS))
    
    # Split dataset
    stratify = np.argmax(y, axis=1) if np.min(np.bincount(np.argmax(y, axis=1))) >= 2 else None
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=0.2,
        random_state=42,
        stratify=stratify,
    )
    
    print(f"Train set size: {X_train.shape}")
    print(f"Test/Val set size: {X_test.shape}")
    
    # Build Keras LSTM model
    model = build_model(len(ACTIONS))
    model.summary()
    
    # Compile
    model.compile(optimizer='adam', loss='categorical_crossentropy', metrics=['accuracy'])
    
    # Setup Callbacks
    early_stop = EarlyStopping(monitor='val_loss', patience=15, restore_best_weights=True, verbose=1)
    os.makedirs(MODELS_DIR, exist_ok=True)
    checkpoint_path = MODELS_DIR / 'gesture_lstm.keras'
    checkpoint = ModelCheckpoint(checkpoint_path, monitor='val_loss', save_best_only=True, verbose=1)
    
    # Fit Model
    print("Training model...")
    epochs = int(os.environ.get("SIGNTALK_EPOCHS", "100"))
    history = model.fit(
        X_train, 
        y_train, 
        epochs=epochs, 
        batch_size=32, 
        validation_data=(X_test, y_test),
        callbacks=[early_stop, checkpoint]
    )
    
    # Evaluation
    loss, accuracy = model.evaluate(X_test, y_test)
    with open(MODELS_DIR / 'labels.json', 'w', encoding='utf-8') as f:
        json.dump([str(action) for action in ACTIONS], f, ensure_ascii=False, indent=2)
    with open(MODELS_DIR / 'capture_metadata.json', 'w', encoding='utf-8') as f:
        json.dump({'captureProtocol': 'legacy-unknown', 'sequenceLength': SEQUENCE_LENGTH,
                   'features': NO_FEATURES}, f, ensure_ascii=False, indent=2)
    print(f"\nFinal Test Loss: {loss:.4f}")
    print(f"Final Test Accuracy: {accuracy*100:.2f}%")
    print(f"\nModel saved to {checkpoint_path}")
    print(f"Labels saved to {MODELS_DIR / 'labels.json'}")
    return 0

if __name__ == '__main__':
    raise SystemExit(train())
