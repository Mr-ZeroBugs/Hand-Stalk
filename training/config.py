import numpy as np
import os
from pathlib import Path

TRAINING_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = TRAINING_DIR.parent

DATA_PATH = Path(os.environ.get('SIGNTALK_DATA_PATH', TRAINING_DIR / 'data')).resolve()
MODELS_DIR = Path(os.environ.get('SIGNTALK_MODELS_DIR', TRAINING_DIR / 'models')).resolve()
WEB_MODEL_DIR = Path(os.environ.get('SIGNTALK_WEB_MODEL_DIR', PROJECT_ROOT / 'client' / 'public' / 'models' / 'gesture_lstm')).resolve()
ACTIONS = np.array([
    # หมวด 1: อาการป่วยและอวัยวะ
    'เจ็บ', 'ปวดหัว', 'ปวดท้อง', 'แน่นหน้าอก', 'ไข้', 'เลือดออก', 'เป็นลม',
    # หมวด 2: ยาและการรักษา
    'กิน', 'น้ำ', 'ยา', 'แพ้ยา', 'ฉีดยา', 'ดีขึ้น',
    # หมวด 3: สถานที่ & ช่วยเหลือด่วน
    'ช่วยด้วย', 'ห้องน้ำ', 'ไป', 'โรงพยาบาล', 'หมอ', 'อุบัติเหตุ',
    # หมวด 4: คำทั่วไปและการตอบรับ
    'สวัสดี', 'ขอบคุณ', 'เอา', 'ไม่เอา', 'ใช่', 'ไม่ใช่', 'ที่ไหน',
    # หมวด 5: ระบุตำแหน่ง & สถานะ
    'ตรงนี้', 'ขอโทษ', 'ไม่เข้าใจ', 'ปกติ'
])
NO_SEQUENCES = 40  # Number of sequences/videos per gesture
SEQUENCE_LENGTH = 30  # Number of frames per video
NO_FEATURES = 126  # 21 landmarks * 3 coords * 2 hands