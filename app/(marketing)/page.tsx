import type { CSSProperties } from "react";
import Link from "next/link";
import { ScrollMotion } from "@/components/motion/scroll-motion";
import styles from "./landing.module.css";

const delay = (ms: number) =>
  ({ "--reveal-delay": `${ms}ms` }) as CSSProperties;

const steps = [
  {
    name: "Cadastre o cliente",
    description:
      "Pessoa física ou jurídica, com validação de CPF/CNPJ e os contatos realmente necessários.",
  },
  {
    name: "Abra um atendimento",
    description:
      "Registre o assunto interno, acompanhe o status e mantenha o histórico de observações.",
  },
  {
    name: "Gere o link de coleta",
    description:
      "Um link individual com token de alta entropia, validade definida e opção de revogação.",
  },
  {
    name: "Receba respostas e arquivos",
    description:
      "O cliente preenche sem criar conta, após ler o aviso de privacidade e finalidade.",
  },
  {
    name: "Revise tudo no CRM",
    description:
      "Respostas e documentos vinculados ao cliente, com download por URL temporária e registro de auditoria.",
  },
];

const privacyPoints = [
  {
    title: "Dados isolados por escritório",
    text: "Cada consulta e escrita opera no escopo da sua organização. Nenhum outro escritório acessa seus clientes ou coletas.",
  },
  {
    title: "Link com validade e controle",
    text: "O token não é exposto em claro no banco, pode expirar ou ser revogado, e a rota pública tem limite de requisições.",
  },
  {
    title: "Arquivos em armazenamento privado",
    text: "Tamanho, extensão e tipo real são verificados no servidor; o download acontece por link assinado de curta duração.",
  },
  {
    title: "A decisão continua sendo sua",
    text: "Recursos de IA produzem rascunhos e análises para revisão profissional. Nenhuma conclusão jurídica é automatizada.",
  },
];

export default function Home() {
  return (
    <div className={styles.page}>
      <ScrollMotion className={styles.progress} />

      <header className={styles.header}>
        <div className={`${styles.container} ${styles.headerInner}`}>
          <Link href="/" className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true">
              <svg
                width="15"
                height="15"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              >
                <path d="M8 2v11M3 13h10M4.5 5h7M4.5 5 2.5 9h4L4.5 5Zm7 0L6.5 9h7l-2.5-4Z" />
              </svg>
            </span>
            JusScale AI
          </Link>

          <nav className={styles.nav} aria-label="Navegação principal">
            <a className={styles.navLink} href="#fluxo">
              Como funciona
            </a>
            <a className={styles.navLink} href="#modulos">
              Módulos
            </a>
            <a className={styles.navLink} href="#privacidade">
              Privacidade
            </a>
          </nav>

          <div className={styles.actions}>
            <Link className={styles.loginLink} href="/login">
              Entrar
            </Link>
            <Link className={styles.primaryButton} href="/cadastro">
              Criar conta
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className={styles.container}>
          <div className={styles.hero}>
            <p className={styles.heroIntro}>
              Para advogados autônomos e escritórios pequenos
            </p>
            <h1 className={`${styles.display} ${styles.heroTitle}`}>
              <span className={styles.heroLine}>
                <span className={styles.heroLineInner}>
                  Colete dados e documentos
                </span>
              </span>
              <span className={styles.heroLine}>
                <span className={styles.heroLineInner}>
                  sem perseguir o cliente
                </span>
              </span>
              <span className={styles.heroLine}>
                <span
                  className={`${styles.heroLineInner} ${styles.italicLine}`}
                >
                  no WhatsApp.
                </span>
              </span>
            </h1>
            <div className={styles.heroRule} aria-hidden="true" />

            <div className={styles.heroBody}>
              <div>
                <p className={styles.heroText}>
                  Gere um link individual por atendimento, receba respostas e
                  arquivos organizados no CRM e mantenha o histórico de cada
                  cliente em um só lugar. Sem integração com o WhatsApp: você
                  compartilha o link, o sistema organiza o que volta.
                </p>
                <div className={styles.heroActions}>
                  <Link className={styles.primaryButton} href="/cadastro">
                    Criar meu escritório
                  </Link>
                  <a className={styles.secondaryLink} href="#fluxo">
                    Ver como funciona
                  </a>
                </div>
              </div>

              <aside
                className={styles.dossier}
                aria-label="Prévia de uma coleta"
              >
                <div className={styles.dossierSpine} aria-hidden="true" />
                <div className={styles.dossierHead}>
                  <div>
                    <p className={styles.dossierEyebrow}>
                      Coleta · atendimento
                    </p>
                    <p className={styles.dossierTitle}>Documentos iniciais</p>
                  </div>
                  <span className={styles.dossierTag}>Publicado</span>
                </div>
                <div className={styles.dossierLink}>
                  Link individual · <span>jusscale.ai/c/••••••••</span> · válido
                  por 7 dias
                </div>
                <ul className={styles.dossierList}>
                  <li className={styles.dossierRow}>
                    <span>Identificação do cliente</span>
                    <span>Recebido</span>
                  </li>
                  <li className={styles.dossierRow}>
                    <span>Comprovante de residência</span>
                    <span>Recebido</span>
                  </li>
                  <li className={styles.dossierRow}>
                    <span>Contrato social</span>
                    <span>Aguardando</span>
                  </li>
                </ul>
                <div className={styles.dossierFoot}>
                  <span>2 respostas · 2 arquivos</span>
                  <span>Vinculado ao cliente</span>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <section id="fluxo" className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHeader}>
              <h2
                className={`${styles.display} ${styles.sectionTitle}`}
                data-reveal="mask"
              >
                <span data-reveal-inner>Do primeiro contato ao dossiê</span>
              </h2>
              <p className={styles.sectionLead} data-reveal>
                O caminho do fluxo principal, do cadastro do cliente até a
                revisão das respostas no escritório.
              </p>
            </div>

            <ol className={styles.flowList}>
              {steps.map((step, index) => (
                <li
                  key={step.name}
                  className={styles.flowItem}
                  data-reveal=""
                  style={delay(index * 85)}
                >
                  <span className={styles.flowNumber}>
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className={styles.flowName}>{step.name}</h3>
                  <p className={styles.flowDescription}>{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="modulos" className={styles.section}>
          <div className={styles.container}>
            <div className={styles.sectionHeader}>
              <h2
                className={`${styles.display} ${styles.sectionTitle}`}
                data-reveal="mask"
              >
                <span data-reveal-inner>Um ambiente, menos retrabalho</span>
              </h2>
              <p className={styles.sectionLead} data-reveal>
                Comece pelo que consome mais tempo na rotina e amplie conforme o
                escritório precisar.
              </p>
            </div>

            <div className={styles.modulesGrid}>
              <article className={styles.module} data-reveal="">
                <span className={styles.moduleStatus}>Disponível hoje</span>
                <h3 className={styles.moduleTitle}>Coleta Inteligente</h3>
                <p className={styles.moduleText}>
                  Formulários com campos configuráveis, modelos reutilizáveis,
                  links individuais com validade e upload de arquivos com
                  verificação no servidor.
                </p>
              </article>
              <article
                className={styles.module}
                data-reveal=""
                style={delay(110)}
              >
                <span className={styles.moduleStatus}>Disponível hoje</span>
                <h3 className={styles.moduleTitle}>CRM Jurídico</h3>
                <p className={styles.moduleText}>
                  Clientes PF e PJ, atendimentos com status, histórico de
                  atividades, busca e filtros, com registro de auditoria das
                  ações sensíveis.
                </p>
              </article>
            </div>

            <p className={styles.roadmapNote} data-reveal>
              <strong>Próximas fases:</strong> Documentos IA para minutas,
              Análise IA de documentos e Assistente Jurídico IA com fontes
              autorizadas, liberados após a validação com escritórios-piloto.
            </p>
          </div>
        </section>

        <section id="privacidade" className={styles.privacy}>
          <div className={styles.container}>
            <h2 className={styles.privacyTitle} data-reveal="mask">
              <span data-reveal-inner>
                Sigilo profissional é fundação, não complemento
              </span>
            </h2>

            <div className={styles.privacyGrid}>
              {privacyPoints.map((point, index) => (
                <div
                  key={point.title}
                  className={styles.privacyItem}
                  data-reveal=""
                  style={delay(index * 90)}
                >
                  <h3 className={styles.privacyItemTitle}>{point.title}</h3>
                  <p className={styles.privacyItemText}>{point.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.container} ${styles.cta}`}>
          <div>
            <h2
              className={`${styles.display} ${styles.ctaTitle}`}
              data-reveal="mask"
            >
              <span data-reveal-inner>Comece pela próxima coleta</span>
            </h2>
            <p className={styles.ctaText} data-reveal>
              Cadastre seu escritório, abra um atendimento e gere o primeiro
              link de coleta em minutos.
            </p>
          </div>
          <div className={styles.ctaAction} data-reveal style={delay(120)}>
            <Link className={styles.primaryButton} href="/cadastro">
              Criar meu escritório
            </Link>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.container} ${styles.footerInner}`}>
          <span>JusScale AI · gestão e automação jurídica</span>
          <div className={styles.footerLinks}>
            <a href="#fluxo">Como funciona</a>
            <a href="#privacidade">Privacidade</a>
            <Link href="/login">Entrar</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
