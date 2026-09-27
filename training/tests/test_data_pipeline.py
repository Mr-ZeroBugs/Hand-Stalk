import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from data_pipeline import prepare_datasets, require_single_capture_protocol


class PrepareDatasetsTests(unittest.TestCase):
    def test_validation_and_test_contain_only_unaugmented_unseen_recordings(self):
        # Each recording carries a unique marker, independent of the split code.
        recordings = np.stack([
            np.full((30, 126), index + 1, dtype=np.float32)
            for index in range(40)
        ])
        labels = np.array([index % 2 for index in range(40)])

        datasets = prepare_datasets(recordings, labels, seed=42)

        train_sources = set(datasets.train_source_ids.tolist())
        val_sources = set(datasets.val_source_ids.tolist())
        test_sources = set(datasets.test_source_ids.tolist())
        self.assertFalse(train_sources & val_sources)
        self.assertFalse(train_sources & test_sources)
        self.assertFalse(val_sources & test_sources)
        self.assertEqual(train_sources | val_sources | test_sources, set(range(40)))
        self.assertEqual(len(datasets.val_x), len(val_sources))
        self.assertEqual(len(datasets.test_x), len(test_sources))
        self.assertGreater(len(datasets.train_x), len(train_sources))

    def test_augmentation_keeps_missing_hand_padding_zero(self):
        recordings = np.zeros((40, 30, 126), dtype=np.float32)
        recordings[:, :, :63] = 0.25
        labels = np.array([index % 2 for index in range(40)])

        datasets = prepare_datasets(recordings, labels, seed=42)

        self.assertTrue(np.all(datasets.train_x[:, :, 63:] == 0))
        self.assertTrue(np.all(datasets.val_x[:, :, 63:] == 0))
        self.assertTrue(np.all(datasets.test_x[:, :, 63:] == 0))

    def test_contributors_are_held_out_when_identity_is_available(self):
        recordings = np.stack([
            np.full((30, 126), index + 1, dtype=np.float32)
            for index in range(80)
        ])
        labels = np.array([index % 2 for index in range(80)])
        contributors = np.array([f"signer-{index // 10}" for index in range(80)])

        datasets = prepare_datasets(recordings, labels, groups=contributors, seed=42)

        train_people = set(contributors[datasets.train_source_ids])
        val_people = set(contributors[datasets.val_source_ids])
        test_people = set(contributors[datasets.test_source_ids])
        self.assertFalse(train_people & val_people)
        self.assertFalse(train_people & test_people)
        self.assertFalse(val_people & test_people)
        self.assertEqual(train_people | val_people | test_people, set(contributors))

    def test_mixed_capture_protocols_are_not_combined_in_one_training_run(self):
        self.assertEqual(require_single_capture_protocol(["fresh-30-v2"] * 3), "fresh-30-v2")
        self.assertEqual(require_single_capture_protocol([None] * 3), "legacy-unknown")
        with self.assertRaisesRegex(ValueError, "mixes capture protocols"):
            require_single_capture_protocol(["fresh-30-v2", "legacy-unknown"])


if __name__ == "__main__":
    unittest.main()
