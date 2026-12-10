// Modelo de dados do projeto. Tudo que o editor salva em project.json.

/** Texto por idioma: { "pt-BR": "Olá" }. O modelo já nasce multi-idioma. */
export type L10n = Record<string, string>;

export type VarType = 'number' | 'boolean' | 'text' | 'list';
export type Value = number | boolean | string | string[];

export interface Variable {
  name: string;
  type: VarType;
  initial: Value;
}

export type CmpOp = '==' | '!=' | '>' | '>=' | '<' | '<=' | 'has' | '!has';
export type Cond =
  | { all: Cond[] }
  | { any: Cond[] }
  | { not: Cond }
  | { var: string; op: CmpOp; value: Value };

export type SetOp = '=' | '+=' | '-=' | 'toggle' | 'push' | 'remove';
export interface Assign {
  var: string;
  op: SetOp;
  value?: Value;
}

export type BgTransition = 'cut' | 'dissolve' | 'slide-left' | 'slide-right';
export type CurtainKind = 'fade' | 'wipe-left' | 'wipe-right';
export type FxKind = 'shake' | 'flash' | 'fade-out' | 'fade-in';

export interface ChoiceOption {
  text: L10n;
  goto: string;
  if?: Cond;
  set?: Assign[];
}

interface Base {
  id: string;
}
export type Command =
  | (Base & { t: 'say'; who: string | null; text: L10n })
  | (Base & { t: 'bg'; asset: string | null; transition: BgTransition; duration: number })
  | (Base & { t: 'show'; char: string; expression: string; x: number; y: number; scale: number })
  | (Base & { t: 'hide'; char: string })
  | (Base & { t: 'expr'; char: string; expression: string })
  | (Base & { t: 'music'; action: 'play' | 'stop'; asset?: string; fade: number })
  | (Base & { t: 'ambient'; action: 'play' | 'stop'; asset?: string; fade: number })
  | (Base & { t: 'sfx'; asset: string })
  | (Base & { t: 'choice'; options: ChoiceOption[] })
  | (Base & { t: 'set'; assign: Assign })
  | (Base & { t: 'if'; cond: Cond; then: string; else?: string })
  | (Base & { t: 'goto'; scene: string })
  | (Base & { t: 'fx'; effect: FxKind; duration: number })
  | (Base & { t: 'curtain'; kind: CurtainKind; duration: number })
  | (Base & { t: 'end' });

export type CommandType = Command['t'];

export interface Scene {
  id: string;
  name: string;
  /** Posição do nó no mapa do editor. */
  x: number;
  y: number;
  commands: Command[];
}

export interface Character {
  id: string;
  name: string;
  color: string;
  /** Retrato (avatar) mostrado na caixa de texto. */
  portrait?: string;
  sprites: { expression: string; asset: string }[];
}

export interface Asset {
  id: string;
  kind: 'image' | 'audio';
  name: string;
  /** Caminho relativo dentro da pasta media/ do projeto. */
  file: string;
}

export interface Project {
  version: 1;
  name: string;
  defaultLanguage: string;
  languages: string[];
  start: string;
  characters: Character[];
  variables: Variable[];
  scenes: Scene[];
  assets: Asset[];
}

/** Jogo exportado: o projeto + dados de build. */
export interface GameData extends Project {
  buildId: string;
  /** assetId -> URL (caminho relativo ou data URI). */
  assetUrls: Record<string, string>;
}
