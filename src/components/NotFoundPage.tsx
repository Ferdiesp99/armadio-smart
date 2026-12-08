import { Link } from 'react-router-dom';
import { PageHeader } from './PageHeader';

export function NotFoundPage() {
  return (
    <section>
      <PageHeader title="Pagina non trovata" />
      <p className="mb-4">La pagina richiesta non esiste.</p>
      <Link className="text-brand-600 underline" to="/">
        Torna alla mappa
      </Link>
    </section>
  );
}
