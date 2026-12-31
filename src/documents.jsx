import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, FileText, Paperclip, Pencil, Trash2, Upload, X } from 'lucide-react';
import { api, authenticatedFetch, downloadPrivateFile } from './api.js';
import { readWordPreview } from './word-preview.js';

const defaultCategories=['Contrato','Comprovante','Nota fiscal','Orçamento','Proposta','Outros'];
const normalize=value=>String(value||'Geral').trim().toLocaleLowerCase('pt-BR');
const categoryOf=doc=>String(doc.category||'Geral').trim()||'Geral';
const wordMime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function CategorySelect({value,onChange,categories,id}){
  const [custom,setCustom]=useState(()=>!categories.some(c=>normalize(c)===normalize(value)));
  const selected=custom?'custom':String(Math.max(0,categories.findIndex(c=>normalize(c)===normalize(value))));
  return <div className="document-category-picker">
    <label htmlFor={id}><span>Categoria</span></label>
    <select id={id} value={selected} onChange={e=>{
      if(e.target.value==='custom'){setCustom(true);onChange('')}
      else{setCustom(false);onChange(categories[Number(e.target.value)])}
    }}>
      {categories.map((c,i)=><option key={normalize(c)} value={i}>{c}</option>)}
      <option value="custom">Criar outra categoria…</option>
    </select>
    {custom&&<label><span>Nome da nova categoria</span>
      <input required maxLength={80} value={value} onChange={e=>onChange(e.target.value)} placeholder="Digite a categoria"/>
    </label>}
  </div>;
}

function DocumentPreview({doc,close}){
  const [preview,setPreview]=useState(null),[error,setError]=useState('');
  const closeRef=useRef(null);
  useEffect(()=>{
    let active=true,url;
    const previous=document.activeElement,overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    closeRef.current?.focus();
    const keydown=e=>{if(e.key==='Escape')close()};
    window.addEventListener('keydown',keydown);
    (async()=>{
      try{
        const response=await authenticatedFetch('/documents/'+doc.id+'/file');
        if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'Não foi possível abrir o documento.')}
        const blob=await response.blob();
        if(!active)return;
        if(doc.mimeType===wordMime){
          const paragraphs=await readWordPreview(blob);
          if(active)setPreview({paragraphs});
        }else if(doc.mimeType==='application/pdf'||doc.mimeType?.startsWith('image/')){
          url=URL.createObjectURL(new Blob([blob],{type:doc.mimeType}));
          setPreview({url});
        }else throw new Error('Este formato não tem prévia disponível.');
      }catch(reason){if(active)setError(reason.message||'Não foi possível abrir o documento.')}
    })();
    return ()=>{
      active=false;if(url)URL.revokeObjectURL(url);
      window.removeEventListener('keydown',keydown);
      document.body.style.overflow=overflow;previous?.focus?.();
    };
  },[doc.id,doc.mimeType,close]);
  return <div className="modal-backdrop document-preview-dialog" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}>
    <section className="document-preview-window" role="dialog" aria-modal="true" aria-label={'Visualizar '+doc.title}>
      <header><div><small>VISUALIZAÇÃO</small><h2>{doc.title}</h2></div><button ref={closeRef} type="button" className="icon-btn" onClick={close} aria-label="Fechar visualização"><X size={20}/></button></header>
      <div className="document-preview-content">
        {error?<p role="alert">{error}</p>:!preview?<p>Carregando documento…</p>:preview.paragraphs?
          <div className="document-word-text"><small>Prévia de texto do documento Word</small>{preview.paragraphs.map((p,i)=><p key={i}>{p||'\u00a0'}</p>)}</div>:
          doc.mimeType==='application/pdf'?<iframe title={doc.title} src={preview.url}/>:<img src={preview.url} alt={doc.title}/>}
      </div>
    </section>
  </div>;
}

export function DocumentsPage({documents=[],vendors=[],tasks=[],expenses=[],refresh,notify,onDelete,canEdit}){
  const fileRef=useRef(null);
  const [file,setFile]=useState(null),[title,setTitle]=useState(''),[target,setTarget]=useState('');
  const [category,setCategory]=useState('Geral'),[uploading,setUploading]=useState(false);
  const [uploadVersion,setUploadVersion]=useState(0);
  const [supplierFilter,setSupplierFilter]=useState(''),[categoryFilter,setCategoryFilter]=useState('');
  const [preview,setPreview]=useState(null),[editing,setEditing]=useState(null),[editCategory,setEditCategory]=useState(''),[saving,setSaving]=useState(false);
  const closePreview=React.useCallback(()=>setPreview(null),[]);
  const categories=[...new Map(['Geral',...defaultCategories,...documents.map(categoryOf)].map(c=>[normalize(c),c])).values()];
  const vendorNames=new Map(vendors.map(v=>[String(v.id),v.name]));
  const describe=doc=>doc.vendorId?'Fornecedor · '+(vendorNames.get(String(doc.vendorId))||'Fornecedor'):
    doc.taskId?'Tarefa · '+(tasks.find(t=>String(t.id)===String(doc.taskId))?.title||'Tarefa'):
    doc.expenseId?'Despesa · '+(expenses.find(e=>String(e.id)===String(doc.expenseId))?.name||'Despesa'):'Geral';
  const filtered=documents.filter(doc=>(!supplierFilter||(supplierFilter==='none'?!doc.vendorId:String(doc.vendorId)===supplierFilter))&&
    (!categoryFilter||normalize(categoryOf(doc))===categoryFilter));
  const upload=async e=>{
    e.preventDefault();if(!file)return;
    const params=new URLSearchParams({fileName:file.name,title:title.trim()||file.name,category:category.trim()||'Geral'});
    if(target)params.set(target.split(':')[0]+'Id',target.split(':')[1]);
    setUploading(true);
    try{
      const response=await authenticatedFetch('/documents?'+params,{method:'POST',headers:{'Content-Type':file.type},body:file});
      if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'Falha ao enviar o arquivo.')}
      await refresh();notify('Documento salvo');setFile(null);setTitle('');setTarget('');setCategory('Geral');setUploadVersion(v=>v+1);
      if(fileRef.current)fileRef.current.value='';
    }catch(error){notify(error.message)}finally{setUploading(false)}
  };
  const download=async doc=>{try{await downloadPrivateFile('/documents/'+doc.id+'/file',doc.originalName)}catch(error){notify(error.message)}};
  const saveCategory=async e=>{
    e.preventDefault();setSaving(true);
    try{
      await api('/documents/'+editing.id,{method:'PATCH',body:JSON.stringify({category:editCategory.trim()||'Geral'})});
      await refresh();setEditing(null);notify('Categoria atualizada');
    }catch(error){notify(error.message)}finally{setSaving(false)}
  };
  return <>
    <div className="page-head"><div><p className="eyebrow">ARQUIVOS DO CASAMENTO</p><h1>Contratos e <em>documentos</em></h1><p>Guarde contratos e comprovantes junto ao fornecedor, tarefa ou despesa.</p></div></div>
    {canEdit&&<section className="document-upload-card">
      <div className="document-upload-heading"><span><Upload size={18}/></span><div><h2>Adicionar documento</h2><p>PDF, imagem ou arquivo Word, até 8 MB.</p></div></div>
      <form onSubmit={upload}>
        <label className={'document-drop'+(file?' has-file':'')}><input ref={fileRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.docx" onChange={e=>setFile(e.target.files?.[0]||null)}/><Paperclip size={16}/><span>{file?file.name:'Escolher arquivo do dispositivo'}</span></label>
        <div className="document-fields document-fields-extended">
          <label><span>Nome para identificar</span><input value={title} onChange={e=>setTitle(e.target.value)} placeholder={file?.name||'Ex.: Contrato do buffet'}/></label>
          <CategorySelect key={uploadVersion} id="upload-document-category" value={category} onChange={setCategory} categories={categories}/>
          <label><span>Vincular a</span><select value={target} onChange={e=>setTarget(e.target.value)}>
            <option value="">Documento geral</option>{vendors.map(v=><option key={'vendor:'+v.id} value={'vendor:'+v.id}>Fornecedor · {v.name}</option>)}
            {tasks.map(t=><option key={'task:'+t.id} value={'task:'+t.id}>Tarefa · {t.title}</option>)}
            {expenses.map(x=><option key={'expense:'+x.id} value={'expense:'+x.id}>Despesa · {x.name}</option>)}
          </select></label>
          <button className="primary" disabled={!file||uploading}>{uploading?'Enviando…':'Salvar documento'}</button>
        </div>
      </form>
    </section>}
    <section className="document-library">
      <header><div><h2>Arquivos salvos</h2><span>{filtered.length} de {documents.length}</span></div></header>
      <div className="document-filters">
        <label>Fornecedor<select value={supplierFilter} onChange={e=>setSupplierFilter(e.target.value)}>
          <option value="">Todos os fornecedores</option><option value="none">Sem fornecedor</option>
          {vendors.map(v=><option key={v.id} value={String(v.id)}>{v.name}</option>)}
        </select></label>
        <label>Categoria<select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}>
          <option value="">Todas as categorias</option>{categories.map(c=><option key={normalize(c)} value={normalize(c)}>{c}</option>)}
        </select></label>
      </div>
      {filtered.length?filtered.map(doc=><article className="document-row document-row-extended" key={doc.id}>
        <div className="document-icon"><FileText size={18}/></div>
        <div className="document-info"><strong>{doc.title}</strong><span>{doc.originalName} · {(Number(doc.fileSize)/1024/1024).toFixed(1)} MB</span></div>
        <div className="document-meta"><span className="document-category-tag">{categoryOf(doc)}</span><small>{describe(doc)}</small></div>
        <div className="document-actions">
          <button className="document-preview" onClick={()=>setPreview(doc)}><Eye size={15}/>Visualizar</button>
          <button className="document-download" onClick={()=>download(doc)}><Download size={15}/>Baixar</button>
          {canEdit&&<><button className="icon-btn" onClick={()=>{setEditing(doc);setEditCategory(categoryOf(doc))}} aria-label={'Editar categoria de '+doc.title}><Pencil size={15}/></button>
            <button className="icon-btn danger" onClick={()=>onDelete(doc)} aria-label={'Excluir '+doc.title}><Trash2 size={15}/></button></>}
        </div>
      </article>):<div className="planning-empty"><FileText size={22}/><strong>{documents.length?'Nenhum documento com estes filtros':'Nenhum documento salvo'}</strong><span>{documents.length?'Altere os filtros para ver outros arquivos.':'Envie um arquivo para começar.'}</span></div>}
    </section>
    {preview&&<DocumentPreview doc={preview} close={closePreview}/>}
    {editing&&<div className="modal-backdrop document-preview-dialog" onMouseDown={e=>{if(e.target===e.currentTarget)setEditing(null)}}>
      <section className="modal" role="dialog" aria-modal="true" aria-label="Editar categoria">
        <button className="modal-close" onClick={()=>setEditing(null)} aria-label="Fechar"><X size={20}/></button>
        <h2>Editar categoria</h2><p>{editing.title}</p>
        <form onSubmit={saveCategory}><CategorySelect key={editing.id} id="edit-document-category" value={editCategory} onChange={setEditCategory} categories={categories}/>
          <button className="primary" disabled={saving}>{saving?'Salvando…':'Salvar categoria'}</button></form>
      </section>
    </div>}
  </>;
}
