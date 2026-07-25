import * as tf from "@tensorflow/tfjs";

const MODEL_BASE_URL = "/models/gesture_lstm";

function extractDtype(value: unknown): unknown {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        const obj = value as Record<string, unknown>;
        if (obj.class_name === "DTypePolicy" || obj.className === "DTypePolicy") {
            const config = (obj.config ?? {}) as Record<string, unknown>;
            return config.name ?? "float32";
        }
    }
    return value;
}

function normalizeLayerConfig(layer: Record<string, unknown>): void {
    const config = layer.config as Record<string, unknown> | undefined;
    if (!config) return;

    if (config.dtype && typeof config.dtype === "object") {
        config.dtype = extractDtype(config.dtype);
    }

    if (layer.class_name === "InputLayer" || layer.className === "InputLayer") {
        // TF.js layers format accepts batchInputShape OR inputShape, never both.
        // Normalise so only inputShape is present.
        const batchShape = (config.batch_input_shape ?? config.batchInputShape) as number[] | undefined;
        delete config.batch_shape;
        delete config.batchInputShape;
        if (!config.inputShape && batchShape) {
            config.inputShape = batchShape.slice(1);
        }
    }

    const nestedLayers = config.layers;
    if (Array.isArray(nestedLayers)) {
        for (const nestedLayer of nestedLayers) {
            if (nestedLayer && typeof nestedLayer === "object") {
                normalizeLayerConfig(nestedLayer as Record<string, unknown>);
            }
        }
    }
}

export function patchKeras3ModelJson(modelJson: Record<string, unknown>): Record<string, unknown> {
    const topology = modelJson.modelTopology as Record<string, unknown> | undefined;
    if (!topology) return modelJson;

    const modelConfig = topology.model_config as Record<string, unknown> | undefined;
    const config = modelConfig?.config as Record<string, unknown> | undefined;
    if (!config) return modelJson;

    if (config.dtype && typeof config.dtype === "object") {
        config.dtype = extractDtype(config.dtype);
    }

    const layers = config.layers;
    if (Array.isArray(layers)) {
        for (const layer of layers) {
            if (layer && typeof layer === "object") {
                normalizeLayerConfig(layer as Record<string, unknown>);
            }
        }
    }

    return modelJson;
}

async function fetchWeightData(baseUrl: string, paths: string[]): Promise<ArrayBuffer> {
    const buffers = await Promise.all(
        paths.map(async (relativePath) => {
            const response = await fetch(`${baseUrl}/${relativePath}`, { cache: "no-store" });
            if (!response.ok) {
                throw new Error(`Failed to fetch model weights: ${relativePath}`);
            }
            return response.arrayBuffer();
        }),
    );

    if (buffers.length === 1) {
        return buffers[0];
    }

    return tf.io.concatenateArrayBuffers(buffers);
}

export async function loadGestureModel(modelUrl = `${MODEL_BASE_URL}/model.json`): Promise<tf.LayersModel> {
    const baseUrl = modelUrl.slice(0, modelUrl.lastIndexOf("/"));
    const modelResponse = await fetch(modelUrl, { cache: "no-store" });
    if (!modelResponse.ok) {
        throw new Error(`Failed to fetch gesture model (${modelResponse.status})`);
    }

    const modelJson = patchKeras3ModelJson(await modelResponse.json());
    const weightsManifest = modelJson.weightsManifest as Array<{
        paths: string[];
        weights: tf.io.WeightsManifestEntry[];
    }>;

    const weightSpecs: tf.io.WeightsManifestEntry[] = [];
    const weightPaths: string[] = [];
    for (const group of weightsManifest) {
        weightSpecs.push(...group.weights);
        weightPaths.push(...group.paths);
    }

    const weightData = await fetchWeightData(baseUrl, weightPaths);

    return tf.loadLayersModel(
        tf.io.fromMemory({
            modelTopology: modelJson.modelTopology,
            weightsManifest,
            format: modelJson.format as string | undefined,
            generatedBy: modelJson.generatedBy as string | undefined,
            convertedBy: modelJson.convertedBy as string | undefined,
            weightSpecs,
            weightData,
        }),
    );
}
