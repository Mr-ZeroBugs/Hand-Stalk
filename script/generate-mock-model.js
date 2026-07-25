import * as tf from '@tensorflow/tfjs';
import fs from 'fs';
import path from 'path';

async function generateMockModel() {
    console.log("Initializing mock sequential model...");
    const model = tf.sequential();
    
    // LSTM Layer 1: input shape is [30, 126] (30 frames, 126 features)
    model.add(tf.layers.lstm({
        units: 64,
        returnSequences: true,
        inputShape: [30, 126],
        activation: 'tanh'
    }));
    model.add(tf.layers.dropout({ rate: 0.3 }));
    
    // LSTM Layer 2
    model.add(tf.layers.lstm({
        units: 128,
        returnSequences: false,
        activation: 'tanh'
    }));
    model.add(tf.layers.dropout({ rate: 0.3 }));
    
    // Dense Layer
    model.add(tf.layers.dense({
        units: 64,
        activation: 'relu'
    }));
    model.add(tf.layers.dropout({ rate: 0.2 }));
    
    // Output Layer (12 classes)
    model.add(tf.layers.dense({
        units: 12,
        activation: 'softmax'
    }));

    console.log("Compiling model...");
    model.compile({
        optimizer: 'adam',
        loss: 'categoricalCrossentropy',
        metrics: ['accuracy']
    });

    console.log("Model summary:");
    model.summary();

    const targetDir = path.resolve('client/public/models/gesture_lstm');
    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    console.log("Serializing model weights and topology...");
    // Save handler to capture weights and topology programmatically
    let savedArtifacts = null;
    await model.save(tf.io.withSaveHandler(async (artifacts) => {
        savedArtifacts = artifacts;
        return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyBytes: 0, weightDataBytes: 0 } };
    }));

    if (!savedArtifacts) {
        throw new Error("Failed to serialize model artifacts.");
    }

    const modelJson = {
        format: "layers-model",
        generatedBy: "TensorFlow.js v" + tf.version.tfjs,
        convertedBy: null,
        modelTopology: savedArtifacts.modelTopology,
        weightsManifest: [{
            paths: ["group1-shard1of1.bin"],
            weights: savedArtifacts.weightSpecs
        }]
    };

    // Write model.json
    const modelJsonPath = path.join(targetDir, 'model.json');
    fs.writeFileSync(modelJsonPath, JSON.stringify(modelJson, null, 2));
    console.log(`Saved model topology to ${modelJsonPath}`);

    // Write weights bin file
    const binPath = path.join(targetDir, 'group1-shard1of1.bin');
    if (savedArtifacts.weightData) {
        fs.writeFileSync(binPath, Buffer.from(savedArtifacts.weightData));
        console.log(`Saved model weights to ${binPath}`);
    } else {
        fs.writeFileSync(binPath, Buffer.alloc(0));
        console.log(`Saved empty weights file to ${binPath}`);
    }

    console.log("\nMock model generation complete!");
}

generateMockModel().catch(err => {
    console.error("Error generating mock model:", err);
    process.exit(1);
});
