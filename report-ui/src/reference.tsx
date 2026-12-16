// Development only: reference page for the visual direction, for the owner to approve (decision D3; docs/09, section 6).
// Uses the real components with the synthetic bundles from fixtures/. This page's labels do not go into the product.
import { render } from 'preact';
import { TextsContext } from './context';
import { textsFor } from './i18n';
import type { ReportBundle } from './data';
import { RatingCard, ActionCard } from './components/cards';
import { Block, Banner, Details, Paste } from './components/basics';
import { AiBlock } from './components/ai';
import { DayBars, HBars, SplitBar, Progress } from './charts/charts';
import full from '../fixtures/full.json';
import red from '../fixtures/red.json';
import './theme/style.css';
import './reference-only.css';

const b = full as unknown as ReportBundle;
const r = red as unknown as ReportBundle;
const T = textsFor('pt-BR');
const p = b.periods[0]!;
const pr = r.periods[0]!;
const SWATCHES = ['--bg', '--surface', '--surface-2', '--ink', '--ink-2', '--line', '--accent', '--data-1', '--data-2', '--data-3', '--data-4', '--green', '--yellow', '--red', '--unrated', '--ai'];
const days = p.spend.byDay.map((d) => ({ label: T.shortDay(d.day), value: d.tokens, shown: T.tokens(d.tokens) }));

function Sheet({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <div class="ref-sheet" data-theme-scope={theme}>
      <div class="section">
        <header class="section-head"><p class="eyebrow">Referência visual · tema {theme === 'light' ? 'claro' : 'escuro'}</p><h1>Títulos de seção, 30 px</h1><p class="lede">Texto corrido de 16 px, largura de leitura limitada a cerca de 72 caracteres por linha. Números em tabela usam algarismos de mesma largura: <span class="num">1.234.567</span>.</p></header>
        <Block title="Cores">
          <div class="ref-swatches">{SWATCHES.map((s) => <div key={s} class="ref-swatch"><span class={`ref-chip ref${s}`} /><code class="small">{s}</code></div>)}</div>
          <p class="muted small">Verde, amarelo e vermelho só aparecem em nota e achado, sempre com a palavra escrita. Gráfico de quantidade usa tons de azul. Roxo marca o que a IA escreveu.</p>
        </Block>
        <div class="grid-3">
          <RatingCard pillar="spend" result={p.ratings.spend} />
          <RatingCard pillar="performance" result={{ rating: 'green', headlines: [{ id: 'performance.default', values: {} }], findings: [] }} />
          <RatingCard pillar="safety" result={pr.ratings.safety} />
        </div>
        <Banner>Faixa de aviso: Ainda lendo seu histórico; os números podem subir.</Banner>
        <Block title="Limite da semana, agora" lead="62% do limite da semana já usado · nesse ritmo, chega a 96% antes de voltar a zero">
          <Progress title="Limite da semana" usedPct={62} projectedPct={96} level="yellow" left="62% usado" right="nesse ritmo: 96%" />
        </Block>
        <Block title="Uso por dia" lead="Barras por dia; o dia mais alto traz o valor escrito; dias sem uso aparecem como traço.">
          <DayBars title="Uso por dia, em tokens" head={['Dia', 'Valor']} points={days} todayLabel={days[days.length - 1]?.label ?? null} />
          <Details><p class="muted">Aqui ficam tabelas, nomes de modelo e o preço de tabela em dólar.</p></Details>
        </Block>
        <Block title="Para onde foi o gasto" lead="38% do gasto em conversas longas">
          <SplitBar title="Para onde foi o gasto" head={['Parte', '%']} parts={[{ label: 'conversas longas', value: 38, shown: '38%' }, { label: 'relendo depois de pausa', value: 22, shown: '22%' }, { label: 'agentes auxiliares', value: 15, shown: '15%' }, { label: 'resto', value: 25, shown: '25%' }]} />
        </Block>
        <Block title="Em que a IA gastou" lead="Barras horizontais ordenadas">
          <HBars title="Em que a IA gastou" head={['Atividade', '%']} points={[{ label: 'editar arquivos', value: 41, shown: '41%' }, { label: 'ler arquivos', value: 27, shown: '27%' }, { label: 'rodar testes', value: 18, shown: '18%' }, { label: 'procurar', value: 9, shown: '9%' }]} />
        </Block>
        <AiBlock id={`ref-ai-${theme}`} title="Leitura da semana" period="últimos 7 dias" analysis="i1" running={false} stalled={false} footer={<p class="ai-usage">As análises desta vez usaram cerca de 3 mil tokens do seu Claude.</p>}>
          <p class="ai-highlight">Texto escrito pela IA fica sempre neste bloco roxo, com o selo.</p>
          <p class="ai-text">Exemplo inventado: você trabalhou 6 dias e usou 62% do limite da semana. A maior parte foi em duas conversas longas sobre a tela de cadastro.</p>
        </AiBlock>
        <AiBlock id={`ref-ai-run-${theme}`} title="Leitura da semana, analisando" period="últimos 7 dias" analysis="i1" running stalled={false} />
        <div class="action-list">{pr.actions.slice(0, 2).map((a, i) => <ActionCard key={a.id} action={a} open={i === 0} />)}</div>
        <Paste text="/claudin config" />
      </div>
    </div>
  );
}

const root = document.getElementById('app');
if (root) render(<TextsContext.Provider value={T}><div class="ref-root"><Sheet theme="light" /><Sheet theme="dark" /></div></TextsContext.Provider>, root);
