import * as THREE from 'three';

class AssetRegistry {
  constructor() {
    this.loader = new THREE.TextureLoader();
    this.cache = new Map();
    this.pending = new Map();
    this.onAssetLoadedCallback = null;
  }

  setOnAssetLoaded(cb) {
    this.onAssetLoadedCallback = cb;
  }

  getTexture(folder, baseName, options = {}) {
    const cleanKey = baseName.toLowerCase();
    const url = `./assets/${folder}/${cleanKey}.png`;
    if (this.cache.has(url)) return this.cache.get(url);

    if (!this.pending.has(url)) {
      const p = new Promise((resolve) => {
        this.loader.load(
          url,
          (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            if (options.repeat) {
              tex.wrapS = THREE.RepeatWrapping;
              tex.wrapT = THREE.RepeatWrapping;
              tex.repeat.set(options.repeat, options.repeat);
            }
            this.cache.set(url, tex);
            this.pending.delete(url);
            if (this.onAssetLoadedCallback) this.onAssetLoadedCallback(url);
            resolve(tex);
          },
          undefined,
          () => {
            this.cache.set(url, null);
            this.pending.delete(url);
            resolve(null);
          }
        );
      });
      this.pending.set(url, p);
    }
    return null;
  }

  getCustomPlantCutout(plantId, seasonId, useFolderAssets = true) {
    if (!useFolderAssets) return null;
    const seasonalKey = `${plantId}_${seasonId}`.toLowerCase();
    return this.getTexture('plants', seasonalKey) || this.getTexture('plants', plantId);
  }
}

export const assets = new AssetRegistry();
