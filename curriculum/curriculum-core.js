/* GP-2.2-A2-R3 — API curricular independente, sem DOM, rede ou RNG. */
(function (root) {
  'use strict';
  const ENGINES = [1, 2, 21, 211];
  const ALIGNMENTS = ['direct', 'partial', 'prerequisite'];
  const ROLES = ['primary', 'complementary'];
  const SPLITS = { eq1a: ['addition', 'subtraction'],
    ar1a: ['perimeter', 'area'], ar1b: ['perimeter', 'area'] };
  const fail = message => { throw new Error('Curriculum: ' + message); };
  const check = (condition, message) => { if (!condition) fail(message); };
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const nonempty = x => typeof x === 'string' && x.trim().length > 0;
  const grade = x => Number.isInteger(x) && x >= 1 && x <= 9;
  const clone = x => JSON.parse(JSON.stringify(x));
  function freeze(x) {
    if (x && typeof x === 'object' && !Object.isFrozen(x)) {
      Object.values(x).forEach(freeze);
      Object.freeze(x);
    }
    return x;
  }
  function options(value, allowed) {
    check(object(value), 'opções devem ser um objeto');
    for (const key of Object.keys(value)) {
      check(Object.hasOwn(allowed, key), 'filtro desconhecido: ' + key);
      check(allowed[key](value[key]), 'filtro inválido: ' + key);
    }
    return value;
  }
  function createCurriculum(catalogInput, matrixInput) {
    const catalog = freeze(clone(catalogInput));
    const matrix = freeze(clone(matrixInput));
    check(object(catalog) && object(matrix), 'dados inválidos');
    check(catalog.schemaVersion === 1 && matrix.schemaVersion === 1, 'schema não suportado');
    check(nonempty(catalog.catalogVersion) && matrix.catalogVersion === catalog.catalogVersion, 'versão do catálogo incompatível');
    check(nonempty(matrix.alignmentVersion) && object(catalog.source), 'metadados ausentes');
    check(Array.isArray(catalog.skills) && Array.isArray(matrix.models), 'listas ausentes');
    const skills = new Map(), models = new Map(), variants = new Map();
    for (const s of catalog.skills) {
      check(object(s) && /^EF\d{2}MA\d{2}$/.test(s.code) && grade(s.grade) &&
        s.grade === Number(s.code.slice(2, 4)) && s.stage === 'EF' &&
        nonempty(s.thematicUnit) && nonempty(s.summary) &&
        s.sourceId === catalog.source.id && Number.isInteger(s.printedPage) &&
        Number.isInteger(s.pdfPage), 'habilidade inválida');
      check(!skills.has(s.code), 'habilidade duplicada: ' + s.code);
      skills.set(s.code, s);
    }
    for (const m of matrix.models) {
      check(object(m) && nonempty(m.modelId) && nonempty(m.topicId) &&
        [1, 2, 3].includes(m.difficulty) && nonempty(m.thematicUnit) &&
        Array.isArray(m.recommendedGrades) && m.recommendedGrades.length > 0 &&
        m.recommendedGrades.every(grade) &&
        Array.isArray(m.visualEngines) && m.visualEngines.every(e => ENGINES.includes(e)) &&
        Array.isArray(m.variants), 'modelo inválido');
      check(!models.has(m.modelId), 'modelo duplicado: ' + m.modelId);
      const split = Object.hasOwn(SPLITS, m.modelId) ? SPLITS[m.modelId] : null;
      check(m.variants.length === (split ? 2 : 1), 'quantidade de subtipos inválida: ' + m.modelId);
      models.set(m.modelId, m);
      for (let i = 0; i < m.variants.length; i++) {
        const v = m.variants[i];
        check(object(v) && v.key === (split ? split[i] : 'default') &&
          v.planSubtype === (split ? i : null) && nonempty(v.label) &&
          Array.isArray(v.associations) && v.associations.length > 0, 'subtipo inválido: ' + m.modelId);
        const seen = new Set();
        const associations = v.associations.map(a => {
          check(object(a) && skills.has(a.skillId) && !seen.has(a.skillId) &&
            ALIGNMENTS.includes(a.alignment) && ROLES.includes(a.role) &&
            nonempty(a.evidence) && Array.isArray(a.limitations) &&
            a.limitations.length > 0 && a.limitations.every(nonempty), 'associação inválida: ' + m.modelId);
          seen.add(a.skillId);
          return Object.assign({}, a, {skill: skills.get(a.skillId)});
        });
        const variantId = m.modelId + '.' + v.key;
        variants.set(variantId, freeze({
          variantId, modelId: m.modelId, topicId: m.topicId, difficulty: m.difficulty,
          recommendedGrades: m.recommendedGrades, thematicUnit: m.thematicUnit,
          prerequisites: m.prerequisites, cognitiveDemand: m.cognitiveDemand,
          visualEngines: m.visualEngines, key: v.key, planSubtype: v.planSubtype,
          label: v.label, associations
        }));
      }
    }
    const getSkill = code => skills.get(code) || null;
    const getModel = id => models.get(id) || null;
    const getVariant = (id, key = 'default') => variants.get(id + '.' + key) || null;
    function listSkills(filters = {}) {
      const f = options(filters, {officialGrade: grade, thematicUnit: nonempty, skillId: nonempty});
      return freeze([...skills.values()].filter(s =>
        (!Object.hasOwn(f, 'officialGrade') || s.grade === f.officialGrade) &&
        (!Object.hasOwn(f, 'thematicUnit') || s.thematicUnit === f.thematicUnit) &&
        (!Object.hasOwn(f, 'skillId') || s.code === f.skillId)));
    }
    function listVariants(filters = {}) {
      // Os filtros de associação precisam coincidir NO MESMO vínculo.
      // thematicUnit refere-se à unidade predominante do modelo.
      const f = options(filters, {
        modelId: nonempty, topicId: nonempty, thematicUnit: nonempty,
        recommendedGrade: grade, difficulty: x => [1, 2, 3].includes(x),
        skillId: nonempty, officialGrade: grade,
        alignment: x => ALIGNMENTS.includes(x), role: x => ROLES.includes(x),
        visualEngine: x => ENGINES.includes(x)
      });
      const has = k => Object.hasOwn(f, k);
      const result = [];
      for (const v of variants.values()) {
        if ((has('modelId') && v.modelId !== f.modelId) ||
            (has('topicId') && v.topicId !== f.topicId) ||
            (has('thematicUnit') && v.thematicUnit !== f.thematicUnit) ||
            (has('recommendedGrade') && !v.recommendedGrades.includes(f.recommendedGrade)) ||
            (has('difficulty') && v.difficulty !== f.difficulty) ||
            (has('visualEngine') && !v.visualEngines.includes(f.visualEngine))) continue;
        const associations = v.associations.filter(a =>
          (!has('skillId') || a.skillId === f.skillId) &&
          (!has('officialGrade') || a.skill.grade === f.officialGrade) &&
          (!has('alignment') || a.alignment === f.alignment) &&
          (!has('role') || a.role === f.role));
        if (associations.length) result.push(freeze(Object.assign({}, v, {associations})));
      }
      return freeze(result);
    }
    function observedVariant(question) {
      check(object(question) && nonempty(question.gid) && nonempty(question.q), 'questão sem identificador ou enunciado');
      check(models.has(question.gid), 'modelo desconhecido: ' + question.gid);
      const text = question.q.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      if (question.gid === 'ar1a' || question.gid === 'ar1b') {
        const match = /calcule\s+(?:o seu|a sua)\s+(perímetro|área)\s*\.$/iu.exec(text);
        check(match, 'operação geométrica não reconhecida');
        return match[1].toLowerCase() === 'área' ? 'area' : 'perimeter';
      }
      if (question.gid === 'eq1a') {
        const match = /\bx\s*([+−-])\s*\d+\s*=\s*\d+\s*$/u.exec(text);
        check(match, 'operação da equação não reconhecida');
        return match[1] === '+' ? 'addition' : 'subtraction';
      }
      return 'default';
    }
    function classifyQuestion(question, context = {}) {
      const c = options(context, {
        engine: x => ENGINES.includes(x),
        planSubtype: x => x === null || x === 0 || x === 1
      });
      const v = getVariant(question && question.gid, observedVariant(question));
      check(v, 'subtipo não cadastrado');
      // V1 pode trocar de gerador em tentativas de evitar repetição.
      // Em todos os motores a classificação vem da questão efetiva.
      if (Object.hasOwn(c, 'planSubtype') && c.engine !== 1)
        check(v.planSubtype === c.planSubtype, 'subtipo real diverge do plano');
      const visualSupport = object(question.figure);
      if (Object.hasOwn(c, 'engine'))
        check(visualSupport === v.visualEngines.includes(c.engine), 'figura diverge do motor informado');
      return freeze(Object.assign({}, v, {visualSupport}));
    }
    function classifyExam(exam, config) {
      check(object(config) && ENGINES.includes(config.engine) && [1, 2, 3].includes(config.l), 'configuração de prova inválida');
      check(object(exam) && Array.isArray(exam.plan) && exam.plan.length > 0 &&
        Array.isArray(exam.versions) && exam.versions.length > 0, 'prova inválida');
      return freeze(exam.versions.map(ver => {
        check(object(ver) && Array.isArray(ver.qs) && ver.qs.length === exam.plan.length, 'versão incompleta');
        return {letter: ver.letra, questions: ver.qs.map((q, i) => {
          const context = {engine: config.engine};
          if (config.engine !== 1) {
            const p = exam.plan[i];
            const gen = p && p.t && p.t.gens && p.t.gens[config.l] && p.t.gens[config.l][p.gi];
            check(gen && gen.id === q.gid && Object.hasOwn(p, 'subtype'), 'modelo real diverge do plano');
            context.planSubtype = p.subtype;
          }
          return Object.assign({position: i + 1}, classifyQuestion(q, context));
        })};
      }));
    }
    return Object.freeze({schemaVersion: 1, catalogVersion: catalog.catalogVersion,
      alignmentVersion: matrix.alignmentVersion, getSkill, getModel, getVariant,
      listSkills, listVariants, classifyQuestion, classifyExam});
  }
  const api = Object.freeze({createCurriculum});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GeradorCurriculum = api;
})(typeof window !== 'undefined' ? window : globalThis);
