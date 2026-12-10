import { describe, expect, test } from 'vitest';
import { parseProject, ProjectFileError, serializeProject } from '../src/shared/project-file';
import type { Project } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

/** Um projeto com um pouco de tudo, para testar ida e volta. */
function fullProject(): Project {
  const p = createBlankProject('Festa Junina');
  const s1 = p.scenes[0]!;
  p.characters.push({
    id: 'c1', name: 'Ana', color: '#C2566B', portrait: 'a3',
    sprites: [{ expression: 'normal', asset: 'a1' }, { expression: 'sorrindo', asset: null }],
  });
  p.variables.push(
    { id: 'v1', name: 'afinidade', type: 'number', initial: 0 },
    { id: 'v2', name: 'mochila', type: 'list', initial: ['bilhete'] },
  );
  p.assets.push({ id: 'a1', kind: 'image', name: 'Ana normal', file: 'ana-normal.png' });
  p.notes.push({ id: 'n1', x: 10, y: 20, text: 'afinidade sobe!', color: '#F2D88E' });
  p.zones.push({ id: 'z1', x: 0, y: 0, w: 300, h: 400, title: 'Ramificação da Ana', color: '#E59AA4' });
  p.scenes.push({ id: 's2', name: 'Pátio', x: 300, y: 80, color: '#E59AA4', commands: [] });
  s1.commands = [
    { id: 'k1', t: 'bg', asset: null, transition: 'dissolve', duration: 0.5 },
    { id: 'k2', t: 'show', char: 'c1', expression: 'normal', x: 70, y: 0, scale: 1 },
    { id: 'k3', t: 'say', who: 'c1', text: { 'pt-BR': 'Oi!' } },
    { id: 'k4', t: 'say', who: null, text: { 'pt-BR': 'Uma brisa passa.' } },
    { id: 'k5', t: 'music', action: 'play', asset: null, fade: 1 },
    { id: 'k6', t: 'set', assign: { var: 'v1', op: '+=', value: 1 } },
    {
      id: 'k7', t: 'choice', options: [
        { text: { 'pt-BR': 'Ajudar' }, goto: 's2', if: { all: [{ var: 'v1', op: '>', value: 0 }, { not: { var: 'v2', op: 'has', value: 'mapa' } }] }, set: [{ var: 'v2', op: '+=', value: 'mapa' }] },
        { text: { 'pt-BR': 'Ir embora' }, goto: '' },
      ],
    },
    { id: 'k8', t: 'if', cond: { any: [] }, then: 's2', else: null },
    { id: 'k9', t: 'fx', effect: 'shake', duration: 0.5 },
    { id: 'k10', t: 'curtain', kind: 'wipe-left', duration: 1 },
    { id: 'k11', t: 'goto', scene: 's2' },
    { id: 'k12', t: 'end' },
  ];
  return p;
}

describe('salvar e abrir', () => {
  test('abrir o que foi salvo devolve exatamente o mesmo projeto', () => {
    const p = fullProject();
    expect(parseProject(serializeProject(p))).toEqual(p);
  });

  test('salvar duas vezes gera o mesmo texto (bom para o Git)', () => {
    const text = serializeProject(fullProject());
    expect(serializeProject(parseProject(text))).toBe(text);
  });

  test('a ordem das chaves no arquivo não importa', () => {
    const p = createBlankProject('X');
    const shuffled = JSON.stringify(Object.fromEntries(Object.entries(p).reverse()));
    expect(serializeProject(parseProject(shuffled))).toBe(serializeProject(p));
  });

  test('campos opcionais que faltam ganham valor padrão', () => {
    const minimal = { format: 'palquinho', version: 1, scenes: [{ id: 's1', commands: [] }] };
    const p = parseProject(JSON.stringify(minimal));
    expect(p.name).toBe('Sem nome');
    expect(p.start).toBe('s1');
    expect(p.languages).toEqual(['pt-BR']);
    expect(p.notes).toEqual([]);
    expect(p.zones).toEqual([]);
  });

  test('cena inicial inexistente vira a primeira cena', () => {
    const p = createBlankProject('X');
    const text = JSON.stringify({ ...p, start: 'nao-existe' });
    expect(parseProject(text).start).toBe(p.scenes[0]!.id);
  });
});

describe('arquivos com problema dão mensagem clara', () => {
  const fails = (text: string, msg: RegExp) => {
    expect(() => parseProject(text)).toThrow(ProjectFileError);
    expect(() => parseProject(text)).toThrow(msg);
  };
  const withScene = (commands: unknown[]) =>
    JSON.stringify({ format: 'palquinho', version: 1, scenes: [{ id: 's1', name: 'Início', commands }] });

  test('JSON quebrado', () => fails('{ "format": "palq', /corrompido/));
  test('arquivo de outro programa', () => fails('{"nome":"x"}', /não é um projeto do Palquinho/));
  test('versão mais nova do Palquinho', () =>
    fails(JSON.stringify({ format: 'palquinho', version: 99, scenes: [] }), /versão mais nova/));
  test('sem versão', () => fails(JSON.stringify({ format: 'palquinho', scenes: [] }), /versão válido/));
  test('sem cenas', () => fails(JSON.stringify({ format: 'palquinho', version: 1, scenes: [] }), /pelo menos uma cena/));
  test('comando desconhecido diz em que cena está', () =>
    fails(withScene([{ id: 'k1', t: 'dançar' }]), /cena "Início" › commands\[1\]: tipo de comando desconhecido/));
  test('texto no lugar de número', () =>
    fails(withScene([{ id: 'k1', t: 'fx', effect: 'flash', duration: 'rápido' }]), /"duration" deveria ser um número/));
  test('ids repetidos', () =>
    fails(withScene([{ id: 'k1', t: 'end' }, { id: 'k1', t: 'end' }]), /aparece mais de uma vez/));
  test('valor inicial que não combina com o tipo', () =>
    fails(
      JSON.stringify({ format: 'palquinho', version: 1, scenes: [{ id: 's1', commands: [] }],
        variables: [{ id: 'v1', name: 'vidas', type: 'number', initial: 'três' }] }),
      /variável "vidas".*não combina/,
    ));
});
