import { useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { useAuth } from '../../features/auth/auth-context';
import { catalogScope, expireLocalCatalog } from '../../features/catalog/catalog-local';
import { createOption, createOptionGroup, listOptionGroups, updateOption, updateOptionGroup } from '../../features/catalog/catalog.api';
import type { CatalogOption, OptionGroup } from '../../features/catalog/catalog.types';
import { ApiError } from '../../lib/api';

const money = (value: string) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value));
type Editor = { kind: 'group'; group?: OptionGroup } | { kind: 'option'; group: OptionGroup; option?: CatalogOption };
export function OptionGroupsPage() {
  const { session } = useAuth();
  return <OptionGroupsManager key={catalogScope()} companyId={session?.company?.id} permissions={session?.permissions ?? []} />;
}
function OptionGroupsManager({ companyId, permissions }: { companyId?: string; permissions: string[] }) {
  const client = useQueryClient();
  const scope = catalogScope();
  const query = useQuery({ queryKey: ['option-groups', scope, 'all'], queryFn: () => listOptionGroups(true) });
  const [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState('');
  const [minimum, setMinimum] = useState('0');
  const [maximum, setMaximum] = useState('1');
  const [required, setRequired] = useState(false);
  const [price, setPrice] = useState('0,00');
  const [order, setOrder] = useState('0');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmation, setConfirmation] = useState<{ label: string; action: () => Promise<unknown> } | null>(null);
  const canCreate = permissions.includes('product.create');
  const canEdit = permissions.includes('product.update');

  function open(next: Editor) {
    setEditor(next); setConfirmation(null); setError(''); setNotice('');
    setName(next.kind === 'group' ? next.group?.name ?? '' : next.option?.name ?? '');
    if (next.kind === 'group') {
      setMinimum(String(next.group?.minSelections ?? 0)); setMaximum(String(next.group?.maxSelections ?? 1)); setRequired(next.group?.required ?? false);
    } else {
      setPrice(next.option?.price.replace('.', ',') ?? '0,00');
      setOrder(String(next.option?.sortOrder ?? Math.max(-1, ...next.group.options.map(option => option.sortOrder)) + 1));
    }
  }
  async function run(action: () => Promise<unknown>, message = 'Alterações salvas.') {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try { await action(); setEditor(null); setConfirmation(null); setNotice(message); }
    catch (reason) { setError(reason instanceof ApiError ? reason.message : 'Não foi possível salvar as alterações. Tente novamente.'); }
    finally {
      await (async () => {
        await expireLocalCatalog(scope);
        await Promise.all([
          client.invalidateQueries({ queryKey: ['option-groups', scope] }),
          client.invalidateQueries({ queryKey: ['products', scope] }),
          client.invalidateQueries({ queryKey: ['product'] }),
        ]);
      })().catch(() => setError('Não foi possível atualizar os dados. Recarregue a lista.'));
      lock.current = false; setBusy(false);
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editor) return;
    const trimmed = name.trim();
    if (trimmed.length < (editor.kind === 'group' ? 2 : 1) || trimmed.length > 100) { setError('Informe um nome válido de até 100 caracteres.'); return; }
    if (editor.kind === 'group') {
      const min = Number(minimum), max = Number(maximum);
      if (!minimum || !maximum || !Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min < 0 || max < 1 || min > max) { setError('O mínimo deve ser um inteiro não negativo e não pode superar o máximo. O máximo deve ser pelo menos 1.'); return; }
      const input = { name: trimmed, minSelections: min, maxSelections: max, required, active: editor.group?.active ?? true };
      void run(() => editor.group ? updateOptionGroup(editor.group.id, input) : createOptionGroup({ ...input, companyId }));
    } else {
      const normalized = price.trim().replace(',', '.'); const sortOrder = Number(order);
      if (!/^\d{1,10}(\.\d{1,2})?$/.test(normalized) || !order || !Number.isSafeInteger(sortOrder) || sortOrder < 0) { setError('Informe um preço não negativo com até duas casas decimais e uma ordem inteira não negativa.'); return; }
      const input = { name: trimmed, price: normalized, sortOrder, active: editor.option?.active ?? true };
      void run(() => editor.option ? updateOption(editor.group.id, editor.option.id, input) : createOption(editor.group.id, input));
    }
  }
  function toggle(label: string, active: boolean, action: () => Promise<unknown>) {
    setEditor(null); setError(''); setNotice('');
    if (active) setConfirmation({ label, action }); else void run(action);
  }
  return <section className="catalog-panel categories-panel option-manager" aria-busy={busy}>
    <header><div><span className="panel-kicker">Personalização</span><h2>Grupos de adicionais</h2></div>{canCreate && <button disabled={busy} onClick={() => open({ kind: 'group' })}><Plus size={15} /> Novo grupo</button>}</header>
    {error && <p role="alert" className="category-error">{error}</p>}{notice && <p role="status">{notice}</p>}
    {editor && <form className="category-editor" onSubmit={save}>
      <h3>{editor.kind === 'group' ? editor.group ? 'Editar grupo' : 'Novo grupo' : editor.option ? 'Editar adicional' : `Novo adicional em ${editor.group.name}`}</h3>
      <fieldset disabled={busy}>
        <label>Nome<input autoFocus required maxLength={100} minLength={editor.kind === 'group' ? 2 : 1} value={name} onChange={e => setName(e.target.value)} /></label>
        {editor.kind === 'group' ? <>
          <label>Mínimo de seleções<input type="number" min={0} step={1} required value={minimum} onChange={e => setMinimum(e.target.value)} /></label>
          <label>Máximo de seleções<input type="number" min={1} step={1} required value={maximum} onChange={e => setMaximum(e.target.value)} /></label>
          <label className="option-required"><input type="checkbox" checked={required} onChange={e => setRequired(e.target.checked)} /> Seleção obrigatória</label>
        </> : <>
          <label>Preço adicional (R$)<input inputMode="decimal" required value={price} onChange={e => setPrice(e.target.value)} /></label>
          <label>Ordem de exibição<input type="number" min={0} step={1} required value={order} onChange={e => setOrder(e.target.value)} /></label>
        </>}
        <div className="category-actions"><button type="submit">{busy ? 'Salvando…' : 'Salvar'}</button><button type="button" onClick={() => { setEditor(null); setError(''); }}>Cancelar</button></div>
      </fieldset>
    </form>}
    {confirmation && <div className="category-confirm" role="group" aria-label="Confirmar desativação"><p>Desativar <strong>{confirmation.label}</strong>? Você poderá reativar depois.</p><div className="category-actions"><button disabled={busy} onClick={() => void run(confirmation.action, 'Desativado com sucesso.')}>Confirmar desativação</button><button disabled={busy} onClick={() => setConfirmation(null)}>Cancelar</button></div></div>}
    {query.isError && <div role="alert"><p>Não foi possível carregar os adicionais.</p><button disabled={query.isFetching} onClick={() => void query.refetch()}>Tentar novamente</button></div>}
    <div className="option-group-grid">{(query.data ?? []).map(group => <article key={group.id}>
      <header><span><SlidersHorizontal size={18} /></span><div><strong>{group.name}</strong><small>{group.required ? 'Obrigatório' : 'Opcional'} · {group.minSelections} a {group.maxSelections} seleções</small></div><i className={group.active ? 'active' : 'inactive'}>{group.active ? 'Ativo' : 'Inativo'}</i></header>
      <div className="category-actions">{canEdit && <><button disabled={busy} onClick={() => open({ kind: 'group', group })}>Editar grupo</button><button disabled={busy} onClick={() => toggle(group.name, group.active, () => updateOptionGroup(group.id, { active: !group.active }))}>{group.active ? 'Desativar grupo' : 'Ativar grupo'}</button></>}{canCreate && <button disabled={busy} onClick={() => open({ kind: 'option', group })}>Novo adicional</button>}</div>
      <ul>{[...group.options].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)).map(option => <li key={option.id}>
        <div className="option-info"><span>{option.name}</span><small>{option.active ? 'Ativo' : 'Inativo'} · Ordem {option.sortOrder}</small><strong>{Number(option.price) > 0 ? `+ ${money(option.price)}` : 'Sem acréscimo'}</strong></div>
        {canEdit && <div className="category-actions"><button disabled={busy} aria-label={`Editar ${option.name}`} onClick={() => open({ kind: 'option', group, option })}>Editar</button><button disabled={busy} aria-label={`${option.active ? 'Desativar' : 'Ativar'} ${option.name}`} onClick={() => toggle(option.name, option.active, () => updateOption(group.id, option.id, { active: !option.active }))}>{option.active ? 'Desativar' : 'Ativar'}</button></div>}
      </li>)}</ul>{!group.options.length && <p>Nenhum adicional neste grupo.</p>}
    </article>)}</div>
    {query.isPending && <div className="orders-empty" role="status"><RefreshCw className="spin" /><span>Carregando adicionais…</span></div>}
    {query.isSuccess && !query.data.length && <div className="orders-empty"><SlidersHorizontal size={31} /><strong>Nenhum grupo de adicionais</strong><span>Crie opções como tamanho, ponto ou acompanhamentos.</span></div>}
  </section>;
}
