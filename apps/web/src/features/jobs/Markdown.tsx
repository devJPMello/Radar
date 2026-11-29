import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Descrição de terceiros: HTML é ignorado e endereços executáveis são removidos
 * pela biblioteca. Imagens não são carregadas, para não rastrear quem lê.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose prose-sm prose-slate max-w-none break-words dark:prose-invert">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: text }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">
              {text}
            </a>
          ),
          img: () => null,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
