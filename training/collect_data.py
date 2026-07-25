import cv2
import numpy as np
import os
import time
import urllib.request
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision

# 1. Download hand_landmarker.task if not present
MODEL_FILE = 'hand_landmarker.task'
if not os.path.exists(MODEL_FILE):
    print("Downloading hand_landmarker.task model...")
    url = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
    urllib.request.urlretrieve(url, MODEL_FILE)
    print("Download complete.")

# Initialize MediaPipe Tasks Hand Landmarker
base_options = python.BaseOptions(model_asset_path=MODEL_FILE)
options = vision.HandLandmarkerOptions(
    base_options=base_options,
    num_hands=2,
    min_hand_detection_confidence=0.7,
    min_hand_presence_confidence=0.5
)
detector = vision.HandLandmarker.create_from_options(options)

# Configuration
from config import DATA_PATH, ACTIONS, NO_SEQUENCES, SEQUENCE_LENGTH, NO_FEATURES

# Create directory structure
for action in ACTIONS:
    os.makedirs(os.path.join(DATA_PATH, action), exist_ok=True)

# Standard Hand Skeleton Connections
CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),        # Thumb
    (0, 5), (5, 6), (6, 7), (7, 8),        # Index
    (5, 9), (9, 10), (10, 11), (11, 12),    # Middle
    (9, 13), (13, 14), (14, 15), (15, 16),  # Ring
    (13, 17), (17, 18), (18, 19), (19, 20), # Pinky
    (0, 17)  # Palm Base
]

def draw_skeleton(frame, hand_landmarks):
    """Draws hand skeleton using OpenCV lines and circles."""
    h, w, _ = frame.shape
    for hand_lms in hand_landmarks:
        # Draw connections
        for connection in CONNECTIONS:
            start_idx, end_idx = connection
            if start_idx < len(hand_lms) and end_idx < len(hand_lms):
                pt1 = (int(hand_lms[start_idx].x * w), int(hand_lms[start_idx].y * h))
                pt2 = (int(hand_lms[end_idx].x * w), int(hand_lms[end_idx].y * h))
                cv2.line(frame, pt1, pt2, (60, 146, 251), 2)  # Electric Orange BGR: (60, 146, 251)
        
        # Draw joints
        for lm in hand_lms:
            pt = (int(lm.x * w), int(lm.y * h))
            cv2.circle(frame, pt, 4, (237, 247, 255), -1)  # BGR Soft White
            cv2.circle(frame, pt, 4, (60, 146, 251), 1)

def extract_landmarks(detection_result):
    """
    Extracts normalized relative x, y, z landmarks for up to 2 hands from Tasks detection results.
    """
    landmarks = []
    if detection_result.hand_landmarks:
        for hand_lms in detection_result.hand_landmarks:
            wrist = hand_lms[0]
            for lm in hand_lms:
                landmarks.extend([lm.x - wrist.x, lm.y - wrist.y, lm.z - wrist.z])
                
    # Pad to 126 features if less than 2 hands are detected
    while len(landmarks) < 126:
        landmarks.append(0.0)
        
    return np.array(landmarks[:126])

def collect_data():
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("Error: Could not open webcam.")
        return

    print("==================================================")
    print(" SIGNTALK GESTURE DATA COLLECTOR (Tasks API)")
    print("==================================================")
    print("Actions to collect:", ACTIONS)
    print("Press 'q' at any time to quit.")
    print("==================================================")
    time.sleep(1)

    for action in ACTIONS:
        existing_files = os.listdir(os.path.join(DATA_PATH, action))
        existing_sequences = [int(f.split('_')[1].split('.')[0]) for f in existing_files if f.startswith('sequence_') and f.endswith('.npy')]
        start_sequence = max(existing_sequences) + 1 if existing_sequences else 0
        
        if start_sequence >= NO_SEQUENCES:
            print(f"Already collected {NO_SEQUENCES} samples for action: '{action}'. Skipping...")
            continue
            
        print(f"\n--- Starting Action: '{action}' (Sample {start_sequence} to {NO_SEQUENCES - 1}) ---")
        
        for sequence in range(start_sequence, NO_SEQUENCES):
            sequence_data = []
            
            while len(sequence_data) < SEQUENCE_LENGTH:
                ret, frame = cap.read()
                if not ret:
                    break
                    
                frame = cv2.flip(frame, 1)
                
                # Run hand tracking
                rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
                detection_result = detector.detect(mp_image)
                
                # Draw landmarks using OpenCV
                if detection_result.hand_landmarks:
                    draw_skeleton(frame, detection_result.hand_landmarks)
                
                # Handle countdown at the beginning of recording
                if len(sequence_data) == 0:
                    cv2.putText(frame, 'STARTING RECORDING IN 2 SECS', (120, 200), 
                               cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 0), 4, cv2.LINE_AA)
                    cv2.putText(frame, f'Collecting for "{action}" - Video #{sequence}', (15, 30), 
                               cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2, cv2.LINE_AA)
                    cv2.imshow('SignTalk Data Collector', frame)
                    cv2.waitKey(2000)
                
                # Extract coordinates
                landmarks = extract_landmarks(detection_result)
                sequence_data.append(landmarks)
                
                # Display recording status
                cv2.putText(frame, f'RECORDING - Frame {len(sequence_data)}/{SEQUENCE_LENGTH}', (15, 200), 
                           cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 255), 4, cv2.LINE_AA)
                cv2.putText(frame, f'Action: "{action}" | Sample #{sequence}', (15, 30), 
                           cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2, cv2.LINE_AA)
                
                cv2.imshow('SignTalk Data Collector', frame)
                
                if cv2.waitKey(10) & 0xFF == ord('q'):
                    cap.release()
                    cv2.destroyAllWindows()
                    print("Data collection stopped by user.")
                    return
            
            npy_path = os.path.join(DATA_PATH, action, f'sequence_{sequence}.npy')
            np.save(npy_path, np.array(sequence_data))
            print(f"Saved {action} Sample #{sequence}")
            cv2.waitKey(500)
            
    cap.release()
    cv2.destroyAllWindows()
    print("\nData collection complete!")

if __name__ == '__main__':
    collect_data()
