import { requireMember } from '@/lib/domain/auth';
import { listCategories, countProductsByCategory } from '@/lib/domain/catalogue';
import { saveCategory, setCategoryArchived } from '@/app/dashboard/actions/catalogue';
import { ActionForm, SubmitButton } from '@/components/action-form';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Categories' };

export default async function CategoriesAdminPage() {
  await requireMember();
  const [categories, counts] = await Promise.all([
    listCategories(true),
    countProductsByCategory(),
  ]);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <section>
        <h1 className="text-2xl font-bold tracking-tight">Categories</h1>
        <p className="hint mt-1">Archived categories stay on past bookings but leave the store.</p>

        <div className="card mt-5">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Products</th>
                  <th>Order</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id}>
                    <td className="font-medium">{category.name}</td>
                    <td>{counts[category.id] ?? 0}</td>
                    <td>{category.sort_order}</td>
                    <td>
                      <span
                        className={`badge ${category.is_archived ? 'bg-stone-100 text-stone-600' : 'bg-emerald-50 text-emerald-800'}`}
                      >
                        {category.is_archived ? 'Archived' : 'Live'}
                      </span>
                    </td>
                    <td className="text-right">
                      <form action={setCategoryArchived}>
                        <input type="hidden" name="id" value={category.id} />
                        <input
                          type="hidden"
                          name="archived"
                          value={category.is_archived ? 'false' : 'true'}
                        />
                        <button className="btn-secondary px-3 py-1.5" type="submit">
                          {category.is_archived ? 'Restore' : 'Archive'}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
                {categories.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--color-muted)]">
                      No categories yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <aside className="card h-fit p-5">
        <h2 className="font-semibold">Add a category</h2>
        <ActionForm action={saveCategory} className="mt-4 space-y-3">
          <div>
            <label className="label" htmlFor="name">Name</label>
            <input id="name" name="name" className="field" required />
          </div>
          <div>
            <label className="label" htmlFor="description">Description</label>
            <textarea id="description" name="description" className="field" rows={3} />
          </div>
          <div>
            <label className="label" htmlFor="sortOrder">Sort order</label>
            <input id="sortOrder" name="sortOrder" type="number" className="field" defaultValue={0} min={0} />
          </div>
          <SubmitButton className="btn-primary w-full">Add category</SubmitButton>
        </ActionForm>
      </aside>
    </div>
  );
}
