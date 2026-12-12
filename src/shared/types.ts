// Modelo de dados do projeto: tudo o que o editor grava no project.json.
// Regra: o que está aqui é o formato do arquivo. Mudou o formato? Suba
// PROJECT_VERSION e escreva uma migração em project-file.ts.

/** Versão atual do formato do project.json. */
export const PROJECT_VERSION = 1;

/** Texto por idioma, ex.: { "pt-BR": "Olá" }. O modelo já nasce multi-idioma. */
export type L10n = Record<string, string>;

// ---------- Variáveis e condições ----------

export type VarType = 'number' | 'boolean' | 'text' | 'list';
export type Value = number | boolean | string | string[];

export interface Variable {
  id: string;
  name: string;
  type: VarType;
  initial: Value;
}

/** == != > >= < <= comparam; has / !has testam se uma lista tem um item. */
export type CmpOp = '==' | '!=' | '>' | '>=' | '<' | '<=' | 'has' | '!has';
export type Cond =
  | { all: Cond[] } // "e"
  | { any: Cond[] } // "ou"
  | { not: Cond } // "não"
  | { var: string; op: CmpOp; value: Value }; // var = id da variável

/** "+=" e "-=" em listas adicionam/removem um item; "toggle" alterna um verdadeiro/falso. */
export type SetOp = '=' | '+=' | '-=' | 'toggle';
/** var = id da variável. */
export interface Assign {
  var: string;
  op: SetOp;
  value?: Value;
}

// ---------- Comandos de uma cena ----------

export type BgTransition = 'cut' | 'dissolve' | 'slide-left' | 'slide-right';
export type CurtainKind = 'fade' | 'wipe-left' | 'wipe-right';
export type FxKind = 'shake' | 'flash' | 'fade-out' | 'fade-in';

export interface ChoiceOption {
  text: L10n;
  /** Cena de destino ('' = ainda sem destino). */
  goto: string;
  if?: Cond;
  set?: Assign[];
}

interface Base {
  id: string;
}
export type Command =
  | (Base & { t: 'say'; who: string | null; text: L10n }) // who null = narrador; '' = sem personagem (a escolher)
  | (Base & { t: 'bg'; asset: string | null; transition: BgTransition; duration: number })
  | (Base & { t: 'show'; char: string; expression: string; x: number; y: number; scale: number })
  | (Base & { t: 'hide'; char: string })
  | (Base & { t: 'expr'; char: string; expression: string })
  | (Base & { t: 'music'; action: 'play' | 'stop'; asset: string | null; fade: number })
  | (Base & { t: 'ambient'; action: 'play' | 'stop'; asset: string | null; fade: number })
  | (Base & { t: 'sfx'; asset: string | null })
  | (Base & { t: 'choice'; options: ChoiceOption[] })
  | (Base & { t: 'set'; assign: Assign })
  | (Base & { t: 'if'; cond: Cond; then: string; else: string | null })
  | (Base & { t: 'goto'; scene: string })
  | (Base & { t: 'fx'; effect: FxKind; duration: number })
  | (Base & { t: 'curtain'; kind: CurtainKind; duration: number })
  | (Base & { t: 'end' });

export type CommandType = Command['t'];

// ---------- Cenas, elenco, mídia ----------

export interface Scene {
  id: string;
  name: string;
  /** Posição do nó no mapa do editor. */
  x: number;
  y: number;
  /** Cor do nó no mapa (só visual). */
  color: string;
  commands: Command[];
}

export interface Sprite {
  expression: string;
  /** Imagem da expressão (null = ainda sem imagem). */
  asset: string | null;
}
export interface Character {
  id: string;
  name: string;
  color: string;
  /** Retrato (avatar) mostrado na caixa de texto. */
  portrait: string | null;
  sprites: Sprite[];
}

export type AssetKind = 'image' | 'audio';
export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  /** Caminho dentro da pasta media/ do projeto. */
  file: string;
}

// ---------- Quadro do mapa (só organização visual, não afeta o jogo) ----------

/** Comentário: post-it que cresce conforme o texto. */
export interface Note {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}
/** Zona: moldura com nome, sempre atrás das cenas. */
export interface Zone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  color: string;
}

// ---------- Projeto ----------

export interface Project {
  format: 'palquinho';
  version: typeof PROJECT_VERSION;
  name: string;
  defaultLanguage: string;
  languages: string[];
  /** Cena onde o jogo começa. */
  start: string;
  scenes: Scene[];
  characters: Character[];
  variables: Variable[];
  assets: Asset[];
  notes: Note[];
  zones: Zone[];
}
