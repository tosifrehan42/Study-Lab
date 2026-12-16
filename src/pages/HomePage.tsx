import { Fragment } from 'react';
import { Card, CardDescription, CardHeader, CardTitle, Container } from '@/components';

interface FoundationPillar {
  readonly index: string;
  readonly title: string;
  readonly description: string;
}

const CORE_STACK = ['React', 'TypeScript', 'Vite', 'Tailwind CSS', 'Lucide'] as const;

const FOUNDATION_PILLARS: ReadonlyArray<FoundationPillar> = [
  {
    index: '01.',
    title: 'Layout and primitives',
    description:
      'Shared container, card, button, and root layout components built on semantic neutral tokens with light and dark modes.',
  },
  {
    index: '02.',
    title: 'Error recovery',
    description:
      'Application-level error boundary and typed error normalization to intercept render failures and present a clear recovery action.',
  },
  {
    index: '03.',
    title: 'Modular structure',
    description:
      'Dedicated directories for pages, components, layouts, hooks, shared libraries, services, types, utilities, styles, and assets.',
  },
];

export function HomePage() {
  return (
    <Container className="py-16 sm:py-24 lg:py-28">
      <section aria-labelledby="starter-heading" className="max-w-3xl">
        <p className="text-sm text-muted-foreground">Workspace foundation</p>
        <h1
          id="starter-heading"
          className="mt-4 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-foreground text-balance"
        >
          A clean foundation for STUDY LABS.
        </h1>
        <p className="mt-5 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg dark:tracking-[0.005em]">
          The base application shell, strict TypeScript configuration, styling tokens, and error handling are in place.
          Dashboard views and study modules are intentionally deferred so features can be built on a tidy baseline.
        </p>

        <p
          aria-label="Core technology stack"
          className="mt-8 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground"
        >
          {CORE_STACK.map((item, index) => (
            <Fragment key={item}>
              {index > 0 ? <span aria-hidden="true">&middot;</span> : null}
              <span>{item}</span>
            </Fragment>
          ))}
        </p>
      </section>

      <div className="my-14 border-t border-border sm:my-16" role="separator" />

      <section aria-labelledby="building-blocks-heading">
        <h2
          id="building-blocks-heading"
          className="font-display text-lg font-semibold tracking-tight text-foreground"
        >
          Included building blocks
        </h2>
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {FOUNDATION_PILLARS.map((pillar) => (
            <Card key={pillar.index}>
              <CardHeader>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{pillar.index}</span>
                <CardTitle className="mt-1">{pillar.title}</CardTitle>
                <CardDescription className="mt-1">{pillar.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>
    </Container>
  );
}
