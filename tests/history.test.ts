import { beforeEach, expect, test } from 'vitest';
import { editor, HISTORY_LIMIT } from '../src/editor/store';
import type { ProjectFolder } from '../src/editor/folder';
import { createBlankProject } from '../src/shared/util';

const folder = { name: 'x' } as ProjectFolder;
const rename = (name: string) => editor.edit((p) => ({ ...p, name }));
const name = () => editor.get().project!.name;

beforeEach(() => editor.open(createBlankProject('a'), folder));

test('desfaz e refaz; nova mudança apaga o refazer', () => {
  rename('b');
  rename('c');
  expect(editor.get()).toMatchObject({ canUndo: true, canRedo: false, dirty: true });
  editor.undo();
  expect(name()).toBe('b');
  editor.undo();
  expect(name()).toBe('a');
  expect(editor.get()).toMatchObject({ canUndo: false, canRedo: true, dirty: false }); // voltou ao salvo
  editor.redo();
  expect(name()).toBe('b');
  rename('d');
  expect(editor.get().canRedo).toBe(false);
});

test('salvar não apaga o histórico e marca a versão salva', () => {
  rename('b');
  editor.markSaved(editor.get().project!);
  expect(editor.get().dirty).toBe(false);
  editor.undo();
  expect(editor.get().dirty).toBe(true);
  editor.redo();
  expect(editor.get().dirty).toBe(false);
});

test('guarda no máximo o limite de passos; abrir outro projeto zera', () => {
  for (let i = 0; i < HISTORY_LIMIT + 20; i++) rename('n' + i);
  let n = 0;
  while (editor.get().canUndo) { editor.undo(); n++; }
  expect(n).toBe(HISTORY_LIMIT);
  editor.open(createBlankProject('z'), folder);
  expect(editor.get()).toMatchObject({ canUndo: false, canRedo: false });
});

test('desfazer tira a seleção de coisas que deixaram de existir', () => {
  editor.edit((p) => ({ ...p, variables: [{ id: 'v', name: 'x', type: 'number', initial: 0 }] }));
  editor.selectVar('v');
  editor.undo();
  expect(editor.get().selectedVar).toBeNull();
  expect(editor.get().selectedScene).toBe(editor.get().project!.start);
});

test('salvar como troca a pasta e o nome sem virar passo', () => {
  rename('b');
  const other = { name: 'copia' } as ProjectFolder;
  editor.moveTo(other, 'copia');
  expect(editor.get()).toMatchObject({ folder: other, dirty: false });
  editor.undo();
  expect(name()).toBe('copia');
});
