import os
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout
import tensorflowjs as tfjs

def generate_mock():
    # Number of classes matching ACTIONS
    # ['ache', 'eat', 'good', 'hurt', 'medicine', 'name', 'slow', 'drug_please', 'idle']
    num_classes = 9 
    
    print("Building mock LSTM model with random weights...")
    model = Sequential([
        LSTM(64, return_sequences=True, activation='tanh', input_shape=(30, 126)),
        Dropout(0.3),
        LSTM(128, return_sequences=False, activation='tanh'),
        Dropout(0.3),
        Dense(64, activation='relu'),
        Dropout(0.2),
        Dense(num_classes, activation='softmax')
    ])
    
    target_dir = os.path.join('..', 'client', 'public', 'models', 'gesture_lstm')
    print(f"Exporting mock model to TensorFlow.js format in '{target_dir}'...")
    os.makedirs(target_dir, exist_ok=True)
    
    tfjs.converters.save_keras_model(model, target_dir)
    print("Mock model generated successfully! You can now test the frontend immediately.")

if __name__ == '__main__':
    generate_mock()
