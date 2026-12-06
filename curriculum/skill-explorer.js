/* GP-2.2-B2-R1 — exploração e seleção consultiva de habilidades. */
(function(root){
  'use strict';
  const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function createSelection(api){
    const all=api.listSkills(),known=new Set(all.map(s=>s.code)),selected=new Set();
    function search(query='',grade='all'){
      if(grade!=='all'&&(!Number.isInteger(grade)||grade<4||grade>9))throw Error('Ano inválido');
      const words=normalize(query).split(/\s+/).filter(Boolean);
      return Object.freeze(all.filter(s=>(grade==='all'||s.grade===grade)&&words.every(w=>normalize([s.code,s.summary,s.thematicUnit].join(' ')).includes(w))));
    }
    function toggle(code,checked){
      if(!known.has(code)||typeof checked!=='boolean')throw Error('Seleção inválida');
      if(checked)selected.add(code);else selected.delete(code);
      return snapshot();
    }
    function clear(){selected.clear();return snapshot();}
    function snapshot(){
      const skills=all.filter(s=>selected.has(s.code));
      const variants=api.listVariants().map(v=>({variantId:v.variantId,modelId:v.modelId,label:v.label,difficulty:v.difficulty,
        associations:v.associations.filter(a=>selected.has(a.skillId))})).filter(v=>v.associations.length);
      const counts={direct:0,partial:0,prerequisite:0,complementary:0};
      for(const v of variants){for(const a of v.associations){counts[a.alignment]++;if(a.role==='complementary')counts.complementary++;}Object.freeze(v.associations);Object.freeze(v);}
      return Object.freeze({skills:Object.freeze(skills),variants:Object.freeze(variants),modelCount:new Set(variants.map(v=>v.modelId)).size,counts:Object.freeze(counts)});
    }
    return Object.freeze({search,toggle,clear,snapshot});
  }
  function mount(doc){
    const get=id=>doc.querySelector('#'+id);
    const query=get('skillQuery'),grade=get('skillGrade'),list=get('skillList'),summary=get('skillSummary'),results=get('skillResults'),chosen=get('skillChosen'),clear=get('skillClear'),status=get('skillStatus');
    if(![query,grade,list,summary,results,chosen,clear,status].every(Boolean))return false;
    try{
      const data=root.GeradorCurriculumBundle;
      const selection=createSelection(root.GeradorCurriculum.createCurriculum(data.catalog,data.matrix));
      const labels={direct:'direta',partial:'parcial',prerequisite:'pré-requisito'};
      function render(){
        const snapshot=selection.snapshot(),ids=new Set(snapshot.skills.map(s=>s.code));
        const g=['4','5','6','7','8','9'].includes(grade.value)?Number(grade.value):'all';
        const found=selection.search(query.value,g);
        status.textContent=found.length+' de 23 habilidades no catálogo inicial.';
        list.innerHTML=found.length?found.map(s=>'<label class="skill-option"><input type="checkbox" value="'+escape(s.code)+'"'+(ids.has(s.code)?' checked':'')+'><span><strong>'+escape(s.code)+'</strong> · '+s.grade+'º ano<small>'+escape(s.summary)+'</small><small>'+escape(s.thematicUnit)+' · BNCC, p. '+s.printedPage+'</small></span></label>').join(''):'<p class="pequeno">Nenhuma habilidade encontrada.</p>';
        chosen.innerHTML=snapshot.skills.map(s=>'<button type="button" class="btn skill-remove" data-skill="'+escape(s.code)+'" aria-label="Remover '+escape(s.code)+'">'+escape(s.code)+' ×</button>').join('');
        clear.disabled=!snapshot.skills.length;
        summary.textContent=snapshot.skills.length+' habilidades selecionadas · '+snapshot.modelCount+' modelos · '+snapshot.variants.length+' variantes.';
        results.innerHTML=snapshot.variants.length?snapshot.variants.map(v=>'<li data-variant="'+escape(v.variantId)+'"><strong>'+escape(v.label)+'</strong><small>Nível '+v.difficulty+' · '+v.associations.map(a=>escape(a.skillId)+' ('+labels[a.alignment]+(a.role==='complementary'?', complementar':'')+')').join(' · ')+'</small></li>').join(''):'<li>Selecione uma ou mais habilidades para consultar as variantes relacionadas.</li>';
      }
      query.value='';grade.value='all';
      query.addEventListener('input',render);grade.addEventListener('change',render);
      list.addEventListener('change',e=>{const t=e.target;if(t&&t.type==='checkbox'){selection.toggle(t.value,t.checked);render();const next=list.querySelector('input[value="'+t.value+'"]');if(next)next.focus();}});
      chosen.addEventListener('click',e=>{const b=e.target.closest('button[data-skill]');if(b){selection.toggle(b.dataset.skill,false);render();query.focus();}});
      clear.addEventListener('click',()=>{selection.clear();render();query.focus();});
      render();query.disabled=false;grade.disabled=false;return true;
    }catch(e){query.disabled=true;grade.disabled=true;clear.disabled=true;list.innerHTML='';results.innerHTML='';chosen.innerHTML='';status.textContent='Consulta de habilidades indisponível. A geração de provas permanece disponível.';return false;}
  }
  const exported=Object.freeze({createSelection,mount});
  if(typeof module!=='undefined'&&module.exports)module.exports=exported;
  else root.GeradorSkillExplorer=exported;
  if(typeof document!=='undefined')mount(document);
})(typeof window!=='undefined'?window:globalThis);
