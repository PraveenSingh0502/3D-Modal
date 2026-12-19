import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ProductConfiguration, SectionDesign } from '../types/configurator';
import type { ProductDefinition, SectionDefinition } from '../types/product';
import { getActiveSections } from '../config/products';
import { renderSectionToCanvas } from '../services/textureRenderer';
import {
  compositeCanopyGlbAtlas,
  type TentGlbVariant,
} from './glbAtlasCompositor';

export type CameraPreset = 'hero' | 'front' | 'back' | 'left' | 'right' | 'top';

interface WallSectionBinding {
  sectionDef: SectionDefinition;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  frontMaterial: THREE.MeshStandardMaterial;
  backMaterial?: THREE.MeshStandardMaterial;
  meshes: THREE.Mesh[];
}

const CAMERA_PRESETS_CANOPY: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [2.25, 1.8, 2.65], target: [0, 1.02, 0] },
  front: { pos: [0, 1.18, 3.05], target: [0, 1.02, 0] },
  back: { pos: [0, 1.18, -3.05], target: [0, 1.02, 0] },
  left: { pos: [-3.05, 1.18, 0], target: [0, 1.02, 0] },
  right: { pos: [3.05, 1.18, 0], target: [0, 1.02, 0] },
  top: { pos: [0, 3.45, 0.75], target: [0, 1.02, 0] },
};

const CAMERA_PRESETS_TABLE: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [2.6, 1.65, 2.8], target: [0, 0.55, 0] },
  front: { pos: [0, 0.95, 3.2], target: [0, 0.55, 0] },
  back: { pos: [0, 0.95, -3.2], target: [0, 0.55, 0] },
  left: { pos: [-3.2, 0.95, 0], target: [0, 0.55, 0] },
  right: { pos: [3.2, 0.95, 0], target: [0, 0.55, 0] },
  top: { pos: [0, 3.6, 0.8], target: [0, 0.5, 0] },
};

const GLB_URLS: Record<TentGlbVariant, string> = {
  'tent-65': '/models/Tent_6.5_6.5.glb',
  'tent-55': '/models/Tent_5_5.glb',
};

const gltfPromiseCache = new Map<TentGlbVariant, Promise<GLTF>>();

function loadTentGltf(variant: TentGlbVariant): Promise<GLTF> {
  const cached = gltfPromiseCache.get(variant);
  if (cached) return cached;
  const loader = new GLTFLoader();
  const promise = loader.loadAsync(GLB_URLS[variant]);
  gltfPromiseCache.set(variant, promise);
  return promise;
}

/**
 * Encapsulates the Three.js WebGL scene, GLB model loading/material binding,
 * OrbitControls, raycasting, and live 2D CanvasTexture synchronization.
 */
export class CanopySceneController {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly productRoot: THREE.Group;
  private readonly highlightGroup: THREE.Group;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private wallBindings = new Map<string, WallSectionBinding>();
  private glbFabricMeshes: THREE.Mesh[] = [];
  private glbAtlasCanvas: HTMLCanvasElement | null = null;
  private glbAtlasTexture: THREE.CanvasTexture | null = null;
  private glbScratchCanvases = new Map<string, HTMLCanvasElement>();
  private activeGlbVariant: TentGlbVariant = 'tent-65';
  private glbLoadSeq = 0;

  private product: ProductDefinition | null = null;
  private latestConfig: ProductConfiguration | null = null;
  private selectedSectionId: string | null = null;
  private autoRotate = false;
  private animationFrameId = 0;
  private resizeObserver: ResizeObserver;
  private pointerDownPos = { x: 0, y: 0 };
  private cameraTween: {
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    progress: number;
  } | null = null;

  private readonly onSelectSection: (sectionId: string) => void;

  constructor(
    container: HTMLElement,
    onSelectSection: (sectionId: string) => void,
  ) {
    this.container = container;
    this.onSelectSection = onSelectSection;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#eef1f5');

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 50);
    this.camera.position.set(...CAMERA_PRESETS_CANOPY.hero.pos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(...CAMERA_PRESETS_CANOPY.hero.target);
    this.controls.minDistance = 1.35;
    this.controls.maxDistance = 7.5;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;

    this.productRoot = new THREE.Group();
    this.highlightGroup = new THREE.Group();
    this.scene.add(this.productRoot);
    this.scene.add(this.highlightGroup);

    this.setupStudioEnvironment();
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private setupStudioEnvironment(): void {
    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.25);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fffdf8', 1.55);
    keyLight.position.set(3.2, 5.4, 3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.5;
    keyLight.shadow.camera.right = 2.5;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#e2e8f0', 0.7);
    fillLight.position.set(-3.5, 2.5, -3.0);
    this.scene.add(fillLight);

    const floorGeo = new THREE.CircleGeometry(5.5, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#e5e9f0',
      roughness: 0.94,
      metalness: 0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(6, 16, '#cbd5e1', '#dce2ea');
    grid.position.y = 0.002;
    this.scene.add(grid);
  }

  private bindEvents(): void {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.handlePointerDown);
    el.addEventListener('pointerup', this.handlePointerUp);
    el.addEventListener('pointermove', this.handlePointerMove);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.cameraTween = null;
  };

  private getClickableObjects(): THREE.Object3D[] {
    const wallMeshes = Array.from(this.wallBindings.values()).flatMap((b) => b.meshes);
    return [...this.glbFabricMeshes, ...wallMeshes];
  }

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.getClickableObjects(), false);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y,
    );
    if (dist > 5) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.getClickableObjects(), false);
    const hit = hits[0];
    if (!hit) return;

    if (typeof hit.object.userData.sectionId === 'string') {
      this.onSelectSection(hit.object.userData.sectionId);
      return;
    }

    if (hit.object.userData.isGlbFabric) {
      const sectionId = this.resolveGlbHitSection(hit.point);
      if (sectionId) {
        this.onSelectSection(sectionId);
      }
    }
  };

  /**
   * Maps a 3D hit coordinate on the single GLB fabric mesh back to one of the
   * 8 customizable sections (peak-* vs valance-* on front/back/left/right).
   */
  private resolveGlbHitSection(point: THREE.Vector3): string {
    const eaveThreshold = this.activeGlbVariant === 'tent-55' ? 1.29 : 1.26;
    const isPeak = point.y >= eaveThreshold;
    const prefix = isPeak ? 'peak' : 'valance';

    if (Math.abs(point.z) >= Math.abs(point.x)) {
      return `${prefix}-${point.z >= 0 ? 'front' : 'back'}`;
    }
    return `${prefix}-${point.x >= 0 ? 'right' : 'left'}`;
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = 1.4;
  }

  public goToPreset(preset: CameraPreset): void {
    const table =
      this.product?.rendererType === 'table-throw-6ft'
        ? CAMERA_PRESETS_TABLE
        : CAMERA_PRESETS_CANOPY;
    const spec = table[preset];
    this.cameraTween = {
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(...spec.pos),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(...spec.target),
      progress: 0,
    };
  }

  public setSelectedSection(sectionId: string | null): void {
    this.selectedSectionId = sectionId;
    this.updateSelectionHighlight();
  }

  private updateSelectionHighlight(): void {
    // Clear previous wireframe highlight
    this.highlightGroup.traverse((obj) => {
      if (obj instanceof THREE.LineLoop) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.highlightGroup.clear();

    // Wall meshes get subtle emissive tint
    for (const [id, binding] of this.wallBindings.entries()) {
      const isSelected = id === this.selectedSectionId;
      binding.frontMaterial.emissive.set(isSelected ? '#1d4ed8' : '#000000');
      binding.frontMaterial.emissiveIntensity = isSelected ? 0.14 : 0;
    }

    if (
      !this.selectedSectionId ||
      this.product?.rendererType !== 'canopy-tent-10x10'
    ) {
      return;
    }

    // Lightweight 3D outline frame around active GLB peak or valance
    const is55 = this.activeGlbVariant === 'tent-55';
    const half = 0.765;
    const eaveY = is55 ? 1.285 : 1.265;
    const valBottom = is55 ? 0.945 : 0.878;
    const apexY = 2.135;

    let pts: THREE.Vector3[] | null = null;
    switch (this.selectedSectionId) {
      case 'peak-front':
        pts = [
          new THREE.Vector3(-half, eaveY, half),
          new THREE.Vector3(half, eaveY, half),
          new THREE.Vector3(0, apexY, 0),
        ];
        break;
      case 'peak-back':
        pts = [
          new THREE.Vector3(half, eaveY, -half),
          new THREE.Vector3(-half, eaveY, -half),
          new THREE.Vector3(0, apexY, 0),
        ];
        break;
      case 'peak-right':
        pts = [
          new THREE.Vector3(half, eaveY, half),
          new THREE.Vector3(half, eaveY, -half),
          new THREE.Vector3(0, apexY, 0),
        ];
        break;
      case 'peak-left':
        pts = [
          new THREE.Vector3(-half, eaveY, -half),
          new THREE.Vector3(-half, eaveY, half),
          new THREE.Vector3(0, apexY, 0),
        ];
        break;
      case 'valance-front':
        pts = [
          new THREE.Vector3(-half, valBottom, half + 0.008),
          new THREE.Vector3(half, valBottom, half + 0.008),
          new THREE.Vector3(half, eaveY, half + 0.008),
          new THREE.Vector3(-half, eaveY, half + 0.008),
        ];
        break;
      case 'valance-back':
        pts = [
          new THREE.Vector3(-half, valBottom, -half - 0.008),
          new THREE.Vector3(half, valBottom, -half - 0.008),
          new THREE.Vector3(half, eaveY, -half - 0.008),
          new THREE.Vector3(-half, eaveY, -half - 0.008),
        ];
        break;
      case 'valance-right':
        pts = [
          new THREE.Vector3(half + 0.008, valBottom, -half),
          new THREE.Vector3(half + 0.008, valBottom, half),
          new THREE.Vector3(half + 0.008, eaveY, half),
          new THREE.Vector3(half + 0.008, eaveY, -half),
        ];
        break;
      case 'valance-left':
        pts = [
          new THREE.Vector3(-half - 0.008, valBottom, -half),
          new THREE.Vector3(-half - 0.008, valBottom, half),
          new THREE.Vector3(-half - 0.008, eaveY, half),
          new THREE.Vector3(-half - 0.008, eaveY, -half),
        ];
        break;
    }

    if (pts) {
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: '#2563eb' });
      this.highlightGroup.add(new THREE.LineLoop(geo, mat));
    }
  }

  public sync(product: ProductDefinition, config: ProductConfiguration): void {
    const structureChanged =
      !this.product ||
      this.product.id !== product.id ||
      this.didStructureChange(this.latestConfig, config);

    this.product = product;
    this.latestConfig = config;

    if (structureChanged) {
      this.rebuildProduct(product, config);
    }

    this.updateTextures(product, config);
    this.updateSelectionHighlight();
  }

  private didStructureChange(
    prev: ProductConfiguration | null,
    next: ProductConfiguration,
  ): boolean {
    if (!prev) return true;
    if (prev.productId !== next.productId) return true;
    if (
      JSON.stringify(prev.selectedOptions) !== JSON.stringify(next.selectedOptions)
    ) {
      return true;
    }
    return (
      JSON.stringify(prev.selectedAddons) !== JSON.stringify(next.selectedAddons)
    );
  }

  private clearProductRoot(): void {
    for (const binding of this.wallBindings.values()) {
      binding.texture.dispose();
      binding.frontMaterial.dispose();
      binding.backMaterial?.dispose();
    }
    this.wallBindings.clear();

    this.glbAtlasTexture?.dispose();
    this.glbAtlasTexture = null;
    this.glbAtlasCanvas = null;
    this.glbFabricMeshes = [];

    this.productRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.productRoot.clear();
  }

  private createPanelBinding(sectionDef: SectionDefinition): WallSectionBinding {
    const canvas = document.createElement('canvas');
    canvas.width = sectionDef.textureWidth;
    canvas.height = sectionDef.textureHeight;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const frontMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.FrontSide,
    });

    const binding: WallSectionBinding = {
      sectionDef,
      canvas,
      texture,
      frontMaterial,
      meshes: [],
    };
    this.wallBindings.set(sectionDef.id, binding);
    return binding;
  }

  private rebuildProduct(
    product: ProductDefinition,
    config: ProductConfiguration,
  ): void {
    this.clearProductRoot();

    if (product.rendererType === 'canopy-tent-10x10') {
      this.buildGlbCanopyTent(product, config);
    } else {
      const activeSections = getActiveSections(product, config.selectedOptions);
      for (const secDef of activeSections) {
        this.createPanelBinding(secDef);
      }
      this.buildTableThrow6ft(config);
    }
  }

  private buildGlbCanopyTent(
    product: ProductDefinition,
    config: ProductConfiguration,
  ): void {
    const variant: TentGlbVariant =
      config.selectedOptions.tentModel === 'tent-55' ? 'tent-55' : 'tent-65';
    this.activeGlbVariant = variant;

    const hasFrame = config.selectedOptions.framePackage !== 'canopy-only';
    const isDoubleSided = config.selectedOptions.printSide === 'double-sided';

    // Prepare 2048x2048 dynamic UV atlas for the GLB's fabric mesh
    const atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = 2048;
    atlasCanvas.height = 2048;
    const atlasTexture = new THREE.CanvasTexture(atlasCanvas);
    atlasTexture.flipY = false;
    atlasTexture.colorSpace = THREE.SRGBColorSpace;
    atlasTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.glbAtlasCanvas = atlasCanvas;
    this.glbAtlasTexture = atlasTexture;

    // Load and mount the user-provided GLB asynchronously (cached after first load)
    const seq = ++this.glbLoadSeq;
    loadTentGltf(variant)
      .then((gltf) => {
        if (seq !== this.glbLoadSeq) return;
        const clonedRoot = gltf.scene.clone(true);

        clonedRoot.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;

          // Hide or ghost frame legs & scissor truss mechanism when Canopy Top Only is chosen
          const objName = obj.name.toLowerCase();
          const parentName = obj.parent?.name.toLowerCase() ?? '';
          const isFramePart =
            objName.includes('leg') ||
            objName.includes('mechanism') ||
            parentName.includes('leg') ||
            parentName.includes('mechanism');

          if (isFramePart) {
            obj.visible = hasFrame;
            obj.castShadow = hasFrame;
            return;
          }

          // Clone material(s) so we preserve the GLB normalMap & roughnessMap while swapping baseColor map
          const swapMaterial = (mat: THREE.Material): THREE.Material => {
            const clonedMat = mat.clone();
            if (
              clonedMat instanceof THREE.MeshStandardMaterial &&
              clonedMat.name.toLowerCase().includes('fabric_mat')
            ) {
              clonedMat.map = atlasTexture;
              clonedMat.needsUpdate = true;
            }
            return clonedMat;
          };

          if (Array.isArray(obj.material)) {
            obj.material = obj.material.map(swapMaterial);
          } else {
            obj.material = swapMaterial(obj.material);
          }

          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.userData.isGlbFabric = true;
          this.glbFabricMeshes.push(obj);
        });

        this.productRoot.add(clonedRoot);
        if (this.product && this.latestConfig) {
          this.updateTextures(this.product, this.latestConfig);
        }
      })
      .catch((err) => {
        console.error('Failed to load tent GLB model:', err);
      });

    // Attach conditional walls & hardware add-ons aligned to the GLB leg coordinates
    const activeSections = getActiveSections(product, config.selectedOptions).filter(
      (s) => s.group === 'Walls',
    );
    for (const secDef of activeSections) {
      this.createPanelBinding(secDef);
    }

    const half = 0.745;
    const eaveY = variant === 'tent-55' ? 1.285 : 1.255;
    const panelW = half * 2;
    const fullWallH = eaveY - 0.01;
    const fullWallY = 0.01 + fullWallH / 2;
    const halfWallH = 0.61;
    const halfWallY = 0.01 + halfWallH / 2;

    const interiorWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.85,
      metalness: 0.02,
      side: THREE.FrontSide,
    });

    const addWall = (
      sectionId: string,
      width: number,
      height: number,
      center: [number, number, number],
      rotationY: number,
    ) => {
      const binding = this.wallBindings.get(sectionId);
      if (!binding) return;

      const geo = new THREE.PlaneGeometry(width, height);
      const outer = new THREE.Mesh(geo, binding.frontMaterial);
      outer.position.set(...center);
      outer.rotation.y = rotationY;
      outer.castShadow = true;
      outer.receiveShadow = true;
      outer.userData.sectionId = sectionId;
      binding.meshes.push(outer);
      this.productRoot.add(outer);

      const backMat = isDoubleSided
        ? new THREE.MeshStandardMaterial({
            map: binding.texture,
            roughness: 0.72,
            metalness: 0.04,
            side: THREE.FrontSide,
          })
        : interiorWhiteMat;
      if (isDoubleSided) {
        binding.backMaterial = backMat;
      }

      const inner = new THREE.Mesh(geo.clone(), backMat);
      inner.position.set(
        center[0] - Math.sin(rotationY) * 0.004,
        center[1],
        center[2] - Math.cos(rotationY) * 0.004,
      );
      inner.rotation.y = rotationY + Math.PI;
      inner.userData.sectionId = sectionId;
      binding.meshes.push(inner);
      this.productRoot.add(inner);
    };

    addWall('wall-back', panelW, fullWallH, [0, fullWallY, -half], 0);
    addWall('wall-left', panelW, fullWallH, [-half, fullWallY, 0], -Math.PI / 2);
    addWall('wall-right', panelW, fullWallH, [half, fullWallY, 0], Math.PI / 2);
    addWall('half-wall-left', panelW, halfWallH, [-half, halfWallY, 0], -Math.PI / 2);
    addWall('half-wall-right', panelW, halfWallH, [half, halfWallY, 0], Math.PI / 2);

    // Optional Sandbag Weight Kit around GLB leg bases
    if (config.selectedAddons.includes('sandbags')) {
      const bagMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
      const corners: Array<[number, number]> = [
        [-0.735, 0.735],
        [0.735, 0.735],
        [0.735, -0.735],
        [-0.735, -0.735],
      ];
      corners.forEach(([cx, cz]) => {
        const bag = new THREE.Mesh(
          new THREE.CylinderGeometry(0.058, 0.068, 0.16, 12),
          bagMat,
        );
        bag.position.set(cx, 0.08, cz);
        bag.castShadow = true;
        this.productRoot.add(bag);
      });
    }

    // Optional LED clamp lights mounted on front interior truss
    if (config.selectedAddons.includes('led-lights')) {
      const lampMat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#fef3c7',
        emissiveIntensity: 0.75,
      });
      [-0.36, 0.36].forEach((lx) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.05), lampMat);
        lamp.position.set(lx, eaveY - 0.06, half - 0.04);
        this.productRoot.add(lamp);
      });
    }
  }

  private buildTableThrow6ft(config: ProductConfiguration): void {
    const w = 2.4;
    const d = 1.0;
    const h = 0.96;

    const addPanel = (
      sectionId: string,
      pw: number,
      ph: number,
      pos: [number, number, number],
      rotX: number,
      rotY: number,
    ) => {
      const binding = this.wallBindings.get(sectionId);
      if (!binding) return;
      const geo = new THREE.PlaneGeometry(pw, ph);
      const mesh = new THREE.Mesh(geo, binding.frontMaterial);
      mesh.position.set(...pos);
      mesh.rotation.set(rotX, rotY, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.sectionId = sectionId;
      binding.meshes.push(mesh);
      this.productRoot.add(mesh);
    };

    if (config.selectedOptions.backStyle === 'open-back') {
      const legMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        metalness: 0.4,
        roughness: 0.5,
      });
      const legCoords: Array<[number, number]> = [
        [-w / 2 + 0.14, -d / 2 + 0.12],
        [w / 2 - 0.14, -d / 2 + 0.12],
      ];
      legCoords.forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, h, 8),
          legMat,
        );
        leg.position.set(lx, h / 2, lz);
        this.productRoot.add(leg);
      });
    }

    addPanel('table-top', w, d, [0, h, 0], -Math.PI / 2, 0);
    addPanel('table-front', w, h, [0, h / 2, d / 2], 0, 0);
    addPanel('table-left', d, h, [-w / 2, h / 2, 0], 0, -Math.PI / 2);
    addPanel('table-right', d, h, [w / 2, h / 2, 0], 0, Math.PI / 2);
    addPanel('table-back', w, h, [0, h / 2, -d / 2], 0, Math.PI);
  }

  public updateTextures(
    product: ProductDefinition,
    config: ProductConfiguration,
  ): void {
    if (
      product.rendererType === 'canopy-tent-10x10' &&
      this.glbAtlasCanvas &&
      this.glbAtlasTexture
    ) {
      const sectionDefs = new Map(product.sections.map((s) => [s.id, s]));
      compositeCanopyGlbAtlas(
        this.glbAtlasCanvas,
        this.activeGlbVariant,
        sectionDefs,
        config,
        this.glbScratchCanvases,
        () => {
          if (this.product && this.latestConfig) {
            this.updateTextures(this.product, this.latestConfig);
          }
        },
      );
      this.glbAtlasTexture.needsUpdate = true;
    }

    for (const [sectionId, binding] of this.wallBindings.entries()) {
      const design: SectionDesign = config.sections[sectionId] ?? {
        sectionId,
        backgroundColor: binding.sectionDef.defaultBackground,
        layers: [],
      };

      renderSectionToCanvas(binding.canvas, binding.sectionDef, design, {
        clipToShape: false,
        fabricShading: true,
        showPrintGuides: false,
        onAsyncImageReady: () => {
          if (this.product && this.latestConfig) {
            this.renderSingleWallTexture(sectionId, this.latestConfig);
          }
        },
      });
      binding.texture.needsUpdate = true;
    }
  }

  private renderSingleWallTexture(
    sectionId: string,
    config: ProductConfiguration,
  ): void {
    const binding = this.wallBindings.get(sectionId);
    if (!binding) return;
    const design = config.sections[sectionId];
    if (!design) return;

    renderSectionToCanvas(binding.canvas, binding.sectionDef, design, {
      clipToShape: false,
      fabricShading: true,
      showPrintGuides: false,
    });
    binding.texture.needsUpdate = true;
  }

  public captureSnapshot(): string | null {
    const prevHighlightVis = this.highlightGroup.visible;
    this.highlightGroup.visible = false;
    this.renderer.render(this.scene, this.camera);
    this.highlightGroup.visible = prevHighlightVis;
    try {
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  private animate = (): void => {
    this.animationFrameId = requestAnimationFrame(this.animate);

    if (this.cameraTween) {
      this.cameraTween.progress = Math.min(1, this.cameraTween.progress + 0.08);
      const t = 1 - Math.pow(1 - this.cameraTween.progress, 3);
      this.camera.position.lerpVectors(
        this.cameraTween.startPos,
        this.cameraTween.endPos,
        t,
      );
      this.controls.target.lerpVectors(
        this.cameraTween.startTarget,
        this.cameraTween.endTarget,
        t,
      );
      if (this.cameraTween.progress >= 1) {
        this.cameraTween = null;
      }
    }

    this.controls.autoRotate = this.autoRotate;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    cancelAnimationFrame(this.animationFrameId);
    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    el.removeEventListener('pointerup', this.handlePointerUp);
    el.removeEventListener('pointermove', this.handlePointerMove);
    this.clearProductRoot();
    this.highlightGroup.clear();
    this.controls.dispose();
    this.renderer.dispose();
    el.remove();
  }
}
