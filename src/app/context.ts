import type { AudioEngine } from '../audio';
import type { SpriteSystem } from '../gfx/sprites/api';
import type { InputManager } from '../input';
import type { SaveFile } from '../meta';
import type { SceneStack } from './scene';

/** Services shared by every scene. */
export interface App {
  input: InputManager;
  audio: AudioEngine;
  sprites: SpriteSystem;
  scenes: SceneStack;
  /** The loaded save. Scenes mutate it and then call persist(). */
  save: SaveFile;
  /** Write the save to storage. Returns false if the write failed; the old save stays intact. */
  persist(): boolean;
  /** Fixed ticks since boot, for menu animation. */
  ticks: number;
}
