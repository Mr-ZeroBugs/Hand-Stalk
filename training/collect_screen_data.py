import cv2
import numpy as np
import os
import time
import urllib.request
import mss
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
                cv2.line(frame, pt1, pt2, (60, 146, 251), 2)  # Electric Orange BGR
        
        # Draw joints
        for lm in hand_lms:
            pt = (int(lm.x * w), int(lm.y * h))
            cv2.circle(frame, pt, 4, (237, 247, 255), -1)  # Soft White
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

def collect_screen_data():
    print("==================================================")
    print(" SIGNTALK SCREEN CAPTURE GESTURE COLLECTOR (Tasks)")
    print("==================================================")
    print("This script will capture the center of your screen.")
    print("Play the sign language video in the center area.")
    print("Press 'q' to quit.")
    print("Press 's' to start recording a sequence.")
    print("==================================================")
    time.sleep(1)

    with mss.mss() as sct:
        # Get the primary monitor
        monitor = sct.monitors[1]
        screen_width = monitor["width"]
        screen_height = monitor["height"]

        # Define capture window in the center of the screen
        width = 800
        height = 600
        left = (screen_width - width) // 2
        top = (screen_height - height) // 2
        
        region = {"top": top, "left": left, "width": width, "height": height}
        
        print(f"Screen dimensions: {screen_width}x{screen_height}")
        print(f"Capture region: {width}x{height} at offset ({left}, {top})")

        for action in ACTIONS:
            # Determine starting sequence number (to allow resuming collection)
            existing_files = os.listdir(os.path.join(DATA_PATH, action))
            existing_sequences = [int(f.split('_')[1].split('.')[0]) for f in existing_files if f.startswith('sequence_') and f.endswith('.npy')]
            start_sequence = max(existing_sequences) + 1 if existing_sequences else 0
            
            if start_sequence >= NO_SEQUENCES:
                print(f"Already collected {NO_SEQUENCES} samples for action: '{action}'. Skipping...")
                continue
                
            print(f"\n--- Current Action: '{action}' (Starting from sample #{start_sequence}) ---")
            
            sequence = start_sequence
            while sequence < NO_SEQUENCES:
                # 1. Preview Loop: Let the user position the video player
                previewing = True
                print(f"Position your video player in the center of the screen.")
                print(f"Press 's' to capture Sample #{sequence} for '{action}'")
                
                while previewing:
                    sct_img = sct.grab(region)
                    frame = np.array(sct_img)
                    frame = cv2.cvtColor(frame, cv2.COLOR_BGRA2BGR)
                    
                    # Run hand tracking
                    image_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=image_rgb)
                    detection_result = detector.detect(mp_image)
                    
                    # Draw landmarks on preview window
                    if detection_result.hand_landmarks:
                        draw_skeleton(frame, detection_result.hand_landmarks)
                    
                    # Draw guide text on preview window
                    cv2.putText(frame, f'PREVIEW - Action: "{action}" | Sample #{sequence}', (15, 30), 
                               cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 0), 2, cv2.LINE_AA)
                    cv2.putText(frame, "Press 's' to RECORD | Press 'q' to QUIT", (15, 70), 
                               cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2, cv2.LINE_AA)
                    
                    # Draw capture region border
                    cv2.rectangle(frame, (0, 0), (width-1, height-1), (0, 255, 0), 2)
                    
                    cv2.imshow('SignTalk Screen Grabber', frame)
                    
                    key = cv2.waitKey(1) & 0xFF
                    if key == ord('s'):
                        previewing = False  # Exit preview loop to start recording
                    elif key == ord('q'):
                        cv2.destroyAllWindows()
                        print("Exiting...")
                        return

                # 2. Recording Loop: Record 30 frames
                print("Recording...")
                sequence_data = []
                
                while len(sequence_data) < SEQUENCE_LENGTH:
                    sct_img = sct.grab(region)
                    frame = np.array(sct_img)
                    frame = cv2.cvtColor(frame, cv2.COLOR_BGRA2BGR)
                    
                    image_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=image_rgb)
                    detection_result = detector.detect(mp_image)
                    
                    landmarks = extract_landmarks(detection_result)
                    sequence_data.append(landmarks)
                    
                    if detection_result.hand_landmarks:
                        draw_skeleton(frame, detection_result.hand_landmarks)
                            
                    # Display recording progress
                    cv2.putText(frame, f'RECORDING: Frame {len(sequence_data)}/{SEQUENCE_LENGTH}', (15, 200), 
                               cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 255), 3, cv2.LINE_AA)
                    cv2.imshow('SignTalk Screen Grabber', frame)
                    cv2.waitKey(33)  # Roughly 30fps

                # Save the sequence
                npy_path = os.path.join(DATA_PATH, action, f'sequence_{sequence}.npy')
                np.save(npy_path, np.array(sequence_data))
                print(f"Saved {action} Sample #{sequence}")
                sequence += 1
                
        cv2.destroyAllWindows()
        print("\nScreen data collection complete!")

if __name__ == '__main__':
    collect_screen_data()
