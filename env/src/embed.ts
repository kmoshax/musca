import { type FeatureExtractionPipeline, pipeline } from "@huggingface/transformers";

const MODEL = "Xenova/multilingual-e5-small";

let encoder: Promise<FeatureExtractionPipeline> | null = null;
const cache = new Map<string, Float32Array>();

const load = () => {
	encoder ??= pipeline("feature-extraction", MODEL, { dtype: "q8" });
	return encoder;
};

const BATCH = 64;
const CACHE_LIMIT = 50_000;

export async function embed(texts: string[]): Promise<Float32Array[]> {
	const missing = [...new Set(texts.filter((t) => !cache.has(t)))];
	const encode = await load();
	for (let i = 0; i < missing.length; i += BATCH) {
		const chunk = missing.slice(i, i + BATCH);
		const out = await encode(chunk, { pooling: "mean", normalize: true });
		const dim = out.dims[1] as number;
		const data = out.data as Float32Array;
		chunk.forEach((t, j) => {
			cache.set(t, data.slice(j * dim, (j + 1) * dim));
		});
		out.dispose();
	}
	const result = texts.map((t) => cache.get(t) as Float32Array);
	for (const key of cache.keys()) {
		if (cache.size <= CACHE_LIMIT) break;
		cache.delete(key);
	}
	return result;
}

export function cosine(a: Float32Array, b: Float32Array): number {
	let dot = 0;
	for (let i = 0; i < a.length; i++) dot += (a[i] as number) * (b[i] as number);
	return dot;
}
