"""Prepare independent gesture recordings for training and evaluation.

The public ``prepare_datasets`` result retains source IDs so a training run can
audit which original recordings ended up in each partition.
"""

from dataclasses import dataclass

import numpy as np
from sklearn.model_selection import GroupShuffleSplit, train_test_split


def require_single_capture_protocol(protocols) -> str:
    """Reject mixes of old variable-duration clips and fixed fresh-frame clips."""
    observed = {protocol or "legacy-unknown" for protocol in protocols}
    if not observed:
        raise ValueError("Dataset has no capture protocol because it contains no samples")
    if len(observed) != 1:
        raise ValueError("Dataset mixes capture protocols; export/train each protocol separately")
    return next(iter(observed))


@dataclass(frozen=True)
class PreparedDatasets:
    train_x: np.ndarray
    train_y: np.ndarray
    val_x: np.ndarray
    val_y: np.ndarray
    test_x: np.ndarray
    test_y: np.ndarray
    train_source_ids: np.ndarray
    val_source_ids: np.ndarray
    test_source_ids: np.ndarray


def augment_training_only(x: np.ndarray, y: np.ndarray, seed: int = 42):
    """Augment examples passed as training data; never pass validation/test data."""
    rng = np.random.default_rng(seed)
    augmented_x = [x]
    augmented_y = [y]

    # Zero coordinates represent a missing hand or a wrist-relative origin.
    # Preserve these masks instead of making absent landmarks look present.
    noise = rng.normal(0, 0.025, x.shape).astype(np.float32)
    augmented_x.append(np.where(x == 0, 0, x + noise).astype(np.float32))
    augmented_y.append(y)

    scales = rng.uniform(0.85, 1.15, (len(x), 1, 1)).astype(np.float32)
    augmented_x.append((x * scales).astype(np.float32))
    augmented_y.append(y)

    dropped = x.copy()
    for sample in dropped:
        dropped_frames = rng.choice(sample.shape[0], size=max(1, sample.shape[0] // 6), replace=False)
        sample[dropped_frames] = 0
    augmented_x.append(dropped)
    augmented_y.append(y)

    return np.concatenate(augmented_x), np.concatenate(augmented_y)


def prepare_datasets(
    x: np.ndarray, y: np.ndarray, seed: int = 42,
    groups: np.ndarray | None = None,
) -> PreparedDatasets:
    """Split original recordings 64/16/20, then augment training only.

    With contributor IDs, the partitions hold out entire people. Without IDs,
    the result is recording-independent but cannot measure unseen signers.
    """
    if len(x) != len(y) or len(x) == 0:
        raise ValueError("Expected the same non-zero number of recordings and labels")

    source_ids = np.arange(len(x))
    if groups is not None:
        groups = np.asarray(groups)
        if len(groups) != len(x) or len(set(groups.tolist())) < 3 or any(not group for group in groups):
            raise ValueError("Signer-held-out evaluation needs IDs for at least three contributors")
        first = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=seed)
        train_val_ids, test_ids = next(first.split(x, y, groups))
        second = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=seed)
        train_rel, val_rel = next(second.split(x[train_val_ids], y[train_val_ids], groups[train_val_ids]))
        train_ids, val_ids = train_val_ids[train_rel], train_val_ids[val_rel]
    else:
        train_val_ids, test_ids = train_test_split(
            source_ids, test_size=0.2, random_state=seed, stratify=y
        )
        train_ids, val_ids = train_test_split(
            train_val_ids, test_size=0.2, random_state=seed,
            stratify=y[train_val_ids]
        )

    expected_classes = set(y.tolist())
    if any(set(y[ids].tolist()) != expected_classes for ids in (train_ids, val_ids, test_ids)):
        raise ValueError("Each partition needs recordings of every class; collect more from each contributor")

    train_x, train_y = augment_training_only(x[train_ids], y[train_ids], seed)
    return PreparedDatasets(
        train_x=train_x,
        train_y=train_y,
        val_x=x[val_ids],
        val_y=y[val_ids],
        test_x=x[test_ids],
        test_y=y[test_ids],
        train_source_ids=train_ids,
        val_source_ids=val_ids,
        test_source_ids=test_ids,
    )
