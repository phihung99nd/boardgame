import type { GameModule } from '@/core';
import { sandboxBot } from './bot';
import {
  sandboxEngine,
  type SandboxAction,
  type SandboxState,
} from './engine';
import { manifest, type SandboxConfig } from './manifest';
import { SandboxBoard } from './ui';

const sandboxModule: GameModule<SandboxState, SandboxAction, SandboxConfig> = {
  manifest,
  engine: sandboxEngine,
  bot: sandboxBot,
  BoardComponent: SandboxBoard,
};

export default sandboxModule;
