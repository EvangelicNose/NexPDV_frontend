import { useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Grid2X2, Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '../../features/auth/auth-context';
import { catalogScope, expireLocalCatalog } from '../../features/catalog/catalog-local';
import { createCategory, deleteCategory, listCategories, listProducts, updateCategory } from '../../features/catalog/catalog.api';
import type { Category } from '../../features/catalog/catalog.types';
import { ApiError } from '../../lib/api';

export function CategoriesPage() {
  const { session } = useAuth();
  return <CategoryManager key={catalogScope()} permissions={session?.permissions ?? []} companyId={session?.company?.id} />;
}

function CategoryManager({ permissions, companyId }: { permissions: string[]; companyId?: string }) {
  const client = useQueryClient();
  const scope = catalogScope();
  const categories = useQuery({ queryKey: ['categories', scope], queryFn: () => listCategories() });
  const products = useQuery({ queryKey: ['products', scope, 'category-count'], queryFn: () => listProducts() });
  const [editor, setEditor] = useState<Category | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const items = categories.data ?? [];
  const canCreate = permissions.includes('product.create');
  const canEdit = permissions.includes('product.update');
  const canDelete = permissions.includes('product.delete');

  function openEditor(category: Category | 'new') {
    setEditor(category); setDeleting(null); setError(''); setNotice('');
    setName(category === 'new' ? '' : category.name);
    setDescription(category === 'new' ? '' : category.description ?? '');
    setSortOrder(category === 'new' ? Math.max(0, ...items.map(item => item.sortOrder)) + 1 : category.sortOrder);
  }

  async function refresh() {
    await expireLocalCatalog(scope);
    await Promise.all([
      client.invalidateQueries({ queryKey: ['categories'] }),
      client.invalidateQueries({ queryKey: ['products', scope] }),
      client.invalidateQueries({ queryKey: ['product'] }),
    ]);
  }

  async function run(action: () => Promise<unknown>, message: string) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await action();
      setEditor(null); setDeleting(null); setNotice(message);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'Não foi possível concluir a operação.');
    } finally {
      await refresh().catch(() => setError('Não foi possível atualizar os dados. Tente recarregar a lista.'));
      lock.current = false; setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 2 || name.trim().length > 100 || description.trim().length > 500 || !Number.isSafeInteger(sortOrder) || sortOrder < 0) {
      setError('Informe um nome de 2 a 100 caracteres, descrição de até 500 caracteres e uma ordem inteira não negativa.'); return;
    }
    void run(() => editor === 'new'
      ? createCategory({ name: name.trim(), description: description.trim() || undefined, sortOrder, companyId })
      : updateCategory((editor as Category).id, { name: name.trim(), description: description.trim() || null, sortOrder }), 'Categoria salva.');
  }

  function move(index: number, direction: number) {
    const reordered = [...items];
    [reordered[index], reordered[index + direction]] = [reordered[index + direction], reordered[index]];
    void run(async () => {
      // Persist in sequence; always reload after failure to reflect any partial changes.
      for (const [position, category] of reordered.entries()) {
        if (category.sortOrder !== position) await updateCategory(category.id, { sortOrder: position });
      }
    }, 'Ordem atualizada.');
  }

  return <section className="catalog-panel categories-panel" aria-busy={busy}>
    <header><div><span className="panel-kicker">Organização</span><h2>Categorias do catálogo</h2></div>
      {canCreate && <button disabled={busy} onClick={() => openEditor('new')}><Plus size={15} /> Nova categoria</button>}
    </header>
    {error && <p role="alert" className="category-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {editor && <form className="category-editor" onSubmit={save}>
      <h3>{editor === 'new' ? 'Nova categoria' : 'Editar categoria'}</h3>
      <fieldset disabled={busy}>
        <label>Nome<input autoFocus required minLength={2} maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Descrição<textarea maxLength={500} value={description} onChange={e => setDescription(e.target.value)} /></label>
        <label>Ordem de exibição<input type="number" required min={0} step={1} value={Number.isNaN(sortOrder) ? '' : sortOrder} onChange={e => setSortOrder(e.target.value === '' ? NaN : Number(e.target.value))} /></label>
        <div className="category-actions"><button type="submit">{busy ? 'Salvando…' : 'Salvar categoria'}</button><button type="button" onClick={() => { setEditor(null); setError(''); }}>Cancelar</button></div>
      </fieldset>
    </form>}
    {deleting && <div className="category-confirm" role="group" aria-label="Confirmar exclusão">
      <p>Excluir a categoria <strong>{deleting.name}</strong>? Categorias com produtos vinculados não podem ser excluídas.</p>
      <div className="category-actions"><button disabled={busy} onClick={() => void run(() => deleteCategory(deleting.id), 'Categoria excluída.')}>Confirmar exclusão</button><button disabled={busy} onClick={() => { setDeleting(null); setError(''); }}>Cancelar</button></div>
    </div>}
    {categories.isError && <div role="alert"><p>Não foi possível carregar as categorias.</p><button disabled={categories.isFetching} onClick={() => void categories.refetch()}>Tentar novamente</button></div>}
    {products.isError && <div role="alert"><p>Não foi possível carregar a quantidade de produtos.</p><button onClick={() => void products.refetch()}>Recarregar contagens</button></div>}
    <div className="category-list">{items.map((category, index) => <article key={category.id}>
      <span className="category-symbol"><Grid2X2 size={18} /></span>
      <div><strong>{category.name}</strong><small>{category.description || 'Sem descrição'}</small></div>
      <b>{products.isError ? 'Contagem indisponível' : products.isPending ? 'Carregando contagem…' : `${(products.data ?? []).filter(product => product.category?.id === category.id).length} produtos`}</b>
      <i className={category.active ? 'active' : 'inactive'}>{category.active ? 'Ativa' : 'Inativa'}</i>
      <div className="category-actions">
        {canEdit && <><button disabled={busy || index === 0 || !!editor || !!deleting} aria-label={`Mover ${category.name} para cima`} onClick={() => move(index, -1)}><ArrowUp size={15} /></button><button disabled={busy || index === items.length - 1 || !!editor || !!deleting} aria-label={`Mover ${category.name} para baixo`} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
          <button disabled={busy} onClick={() => openEditor(category)}>Editar</button>
          <button disabled={busy || !!editor || !!deleting} onClick={() => void run(() => updateCategory(category.id, { active: !category.active }), category.active ? 'Categoria desativada.' : 'Categoria ativada.')}>{category.active ? 'Desativar' : 'Ativar'}</button></>}
        {canDelete && <button disabled={busy} onClick={() => { setDeleting(category); setEditor(null); setError(''); setNotice(''); }}>Excluir</button>}
      </div>
    </article>)}</div>
    {categories.isPending && <div className="orders-empty" role="status"><RefreshCw className="spin" /><span>Carregando categorias…</span></div>}
    {categories.isSuccess && !items.length && <div className="orders-empty"><Grid2X2 size={31} /><strong>Nenhuma categoria cadastrada</strong></div>}
  </section>;
}
