import { type FeatureExtractionPipeline, pipeline } from "@huggingface/transformers";

const MODEL = "Xenova/multilingual-e5-small";

let encoder: Promise<FeatureExtractionPipeline> | null = null;
const cache = new Map<string, Float32Array>();

const load = () => {
	encoder ??= pipeline("feature-extraction", MODEL, { dtype: "q8" });
	return encoder;
};

export async function embed(texts: string[]): Promise<Float32Array[]> {
	const missing = [...new Set(texts.filter((t) => !cache.has(t)))];
	if (missing.length) {
		const out = await (await load())(missing, { pooling: "mean", normalize: true });
		const dim = out.dims[1] as number;
		const data = out.data as Float32Array;
		missing.forEach((t, i) => {
			cache.set(t, data.slice(i * dim, (i + 1) * dim));
		});
	}
	return texts.map((t) => cache.get(t) as Float32Array);
}

export function cosine(a: Float32Array, b: Float32Array): number {
	let dot = 0;
	for (let i = 0; i < a.length; i++) dot += (a[i] as number) * (b[i] as number);
	return dot;
}
