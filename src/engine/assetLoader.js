import * as THREE from 'three';

class AssetRegistry {
  constructor() {
    this.loader = new THREE.TextureLoader();
    this.cache = new Map();
    this.pending = new Map();
    this.customOverrides = new Map();
    this.onAssetLoadedCallback = null;
  }

  setOnAssetLoaded(cb) {
    this.onAssetLoadedCallback = cb;
  }

  registerUploadedFile(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const tex = this.loader.load(url, () => {
        tex.colorSpace = THREE.SRGBColorSpace;
        const baseName = file.name.replace(/\.[^.]+$/, '').toLowerCase();
        this.customOverrides.set(baseName, tex);
        if (this.onAssetLoadedCallback) this.onAssetLoadedCallback(baseName);
        resolve(baseName);
      });
    });
  }

  getTexture(folder, baseName, options = {}) {
    const cleanKey = baseName.toLowerCase();
    if (this.customOverrides.has(cleanKey)) {
      return this.customOverrides.get(cleanKey);
    }

    const url = `./assets/${folder}/${cleanKey}.png`;
    if (this.cache.has(url)) {
      return this.cache.get(url);
    }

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

  // Only activates 3D cutout cards when the user uploaded a live file OR explicitly toggled custom 2D cutouts
  getCustomPlantCutout(plantId, seasonId, useFolderAssets = false) {
    const seasonalKey = `${plantId}_${seasonId}`.toLowerCase();
    if (this.customOverrides.has(seasonalKey)) return this.customOverrides.get(seasonalKey);
    if (this.customOverrides.has(plantId.toLowerCase())) return this.customOverrides.get(plantId.toLowerCase());
    if (!useFolderAssets) return null;
    return this.getTexture('plants', seasonalKey) || this.getTexture('plants', plantId);
  }

  getGroundTexture(textureKey, repeat = 0.28, useFolderAssets = false) {
    if (!useFolderAssets && !this.customOverrides.has(textureKey.toLowerCase())) return null;
    return this.getTexture('textures', textureKey, { repeat });
  }
}

export const assets = new AssetRegistry();
