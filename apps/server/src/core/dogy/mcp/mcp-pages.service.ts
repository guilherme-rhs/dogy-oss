import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { JSONContent } from '@tiptap/core';
import { Page } from '@dogy/db/types/entity.types';
import { PageRepo } from '@dogy/db/repos/page/page.repo';
import { CollaborationGateway } from '../../../collaboration/collaboration.gateway';
import { pageToText } from '../../../collaboration/document-conversion/document-conversion';
import {
  computeBlockRefs,
  editableDocument,
  pageRevision,
} from '../../../collaboration/block-edit/block-refs';
import type { BlockEdit } from '../../../collaboration/block-edit/block-edits.types';
import {
  editableTextRuns,
  literalOffsets,
} from '../../../collaboration/block-edit/block-text';
import { PageHistoryRecorderService } from '../../../collaboration/services/page-history-recorder.service';
import { EnvironmentService } from '../../../integrations/environment/environment.service';
import { PageAccessService } from '../../page/page-access/page-access.service';
import { PageService } from '../../page/services/page.service';
import { TokenAccess } from '../access-token/access-token.service';
import { withoutExternalContent } from './external-content';

export const EDIT_MODES = [
  'acrescentar_no_fim',
  'acrescentar_no_inicio',
  'trocar_trecho',
  'substituir_tudo',
  'renomear',
] as const;

const STALE =
  'A página mudou depois da sua leitura, ou faltou a revisao. Nada foi alterado. Leia a página de novo com ler_pagina e repita com a revisao nova.';

/**
 * The server itself saves a page and checks each edit, so the size of what an
 * AI writes decides how long everybody else waits. 50 thousand blocks is a list
 * of 16 thousand items. A page that is already larger stays as it is.
 */
export const MOST_BLOCKS = 50_000;

export interface PageEdit {
  pagina: string;
  modo: (typeof EDIT_MODES)[number];
  conteudo: string;
  revisao?: string;
  texto_antigo?: string;
}

/** How many of each block and mark a document has. */
function countTypes(doc: JSONContent, counts = new Map<string, number>()) {
  for (const { type } of [doc, ...(doc.marks ?? [])]) {
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  doc.content?.forEach((child) => countTypes(child, counts));
  return counts;
}

function countBlocks(doc: JSONContent): number {
  return (doc.content ?? []).reduce(
    (total, child) => total + countBlocks(child),
    1,
  );
}

export function assertFits(...parts: JSONContent[]) {
  const blocks = parts.reduce((total, part) => total + countBlocks(part), 0);
  if (blocks > MOST_BLOCKS) {
    throw new BadRequestException(
      'A página ficaria grande demais para uma IA gravar. Nada foi alterado. Divida o conteúdo em outras páginas.',
    );
  }
}

/** Reads and edits pages for the MCP server, with the core's own edit path. */
@Injectable()
export class McpPagesService {
  constructor(
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
    private readonly pageService: PageService,
    private readonly collaboration: CollaborationGateway,
    private readonly history: PageHistoryRecorderService,
    private readonly environment: EnvironmentService,
  ) {}

  /** A page that the token cannot see looks the same as one that is missing. */
  private async find(idOrSlug: string, access: TokenAccess) {
    const page = await this.pageRepo.findById(idOrSlug, {
      includeContent: true,
    });
    if (
      !page ||
      page.deletedAt ||
      page.isBase ||
      page.workspaceId !== access.user.workspaceId ||
      !access.spaceIds.includes(page.spaceId)
    ) {
      throw new NotFoundException();
    }
    const { canEdit } = await this.pageAccess
      .validateCanViewWithPermissions(page, access.user, { skipCache: true })
      .catch(() => {
        throw new NotFoundException();
      });
    return { page, canEdit };
  }

  private async findEditable(idOrSlug: string, access: TokenAccess) {
    const { page, canEdit } = await this.find(idOrSlug, access);
    if (!canEdit) {
      throw new BadRequestException(
        'O dono deste token só pode ler esta página.',
      );
    }
    return page;
  }

  /** What is on the screen now, also when someone is typing. */
  private async currentContent(page: Page): Promise<JSONContent> {
    const live = await this.pageService.getLiveContent(page.id);
    return (
      live ?? (page.content as JSONContent) ?? { type: 'doc', content: [] }
    );
  }

  async read(idOrSlug: string, access: TokenAccess) {
    const { page, canEdit } = await this.find(idOrSlug, access);
    const content = await this.currentContent(page);
    return {
      page,
      canEdit,
      revision: pageRevision(editableDocument(content)),
      markdown: () => pageToText(content, 'markdown', access.user.id),
    };
  }

  async create(
    input: {
      titulo: string;
      espaco: string;
      conteudo?: string;
      pagina_mae?: string;
    },
    access: TokenAccess,
  ) {
    const parent = input.pagina_mae
      ? await this.findEditable(input.pagina_mae, access)
      : null;
    if (parent && parent.spaceId !== input.espaco) {
      throw new BadRequestException('A página mãe é de outro espaço.');
    }
    const page = await this.pageService.create(
      access.user.id,
      access.user.workspaceId,
      {
        title: input.titulo,
        spaceId: input.espaco,
        parentPageId: parent?.id,
        content: input.conteudo
          ? await this.toCleanDocument(input.conteudo, access)
          : undefined,
        format: 'json',
      },
    );
    await this.history.recordPageHistory(page.id);
    return page.id;
  }

  async edit(input: PageEdit, access: TokenAccess) {
    const page = await this.findEditable(input.pagina, access);
    if (input.modo === 'renomear') {
      const title = input.conteudo.trim();
      if (!title || title.length > 300) {
        throw new BadRequestException(
          'O título precisa ter de 1 a 300 letras.',
        );
      }
      await this.saveVersion(page.id);
      await this.pageService.update(
        page,
        { pageId: page.id, title },
        access.user,
      );
      await this.saveVersion(page.id);
      return page.id;
    }

    if (input.modo === 'substituir_tudo') {
      const current = await this.assertCanReplace(input, page, access);
      const content = await this.toCleanDocument(
        input.conteudo,
        access,
        current,
      );
      await this.saveVersion(page.id);
      await this.pageService.update(
        page,
        {
          pageId: page.id,
          content,
          operation: 'replace',
          format: 'json',
        },
        access.user,
      );
      await this.saveVersion(page.id);
      return page.id;
    }

    const edit = await this.prepare(input, page, access);
    // The version from before the edit stays in the page history.
    await this.saveVersion(page.id);
    const result = await this.pageService.applyBlockEdits(
      page.id,
      [edit],
      access.user,
      input.revisao,
    );
    if (result.ok === false) {
      throw new BadRequestException(
        result.code === 'stale_revision'
          ? STALE
          : `Nada foi alterado. ${result.error}`,
      );
    }
    await this.saveVersion(page.id);
    return page.id;
  }

  private async saveVersion(pageId: string) {
    await this.collaboration.handleYjsEvent(
      'flushDocument',
      `page.${pageId}`,
      {},
      true,
    );
    await this.history.recordPageHistory(pageId);
  }

  private async prepare(
    input: PageEdit,
    page: Page,
    access: TokenAccess,
  ): Promise<BlockEdit> {
    const current = await this.currentContent(page);
    if (input.modo === 'trocar_trecho') {
      assertFits(current);
      return {
        type: 'replace_text',
        ref: this.locate(current, input.texto_antigo),
        oldText: input.texto_antigo,
        newText: input.conteudo,
      };
    }
    this.assertHasContent(input);
    const { content } = await this.toCleanDocument(
      input.conteudo,
      access,
    );
    assertFits(current, { content });
    return {
      type:
        input.modo === 'acrescentar_no_fim'
          ? 'append_document'
          : 'prepend_document',
      ref: '',
      content,
    };
  }

  private assertHasContent({ conteudo }: PageEdit) {
    if (!conteudo.trim()) {
      throw new BadRequestException('O conteudo está vazio.');
    }
  }

  /** Nothing may be lost: not a new edit, not one being typed, not a block. */
  private async assertCanReplace(
    input: PageEdit,
    page: Page,
    { user }: TokenAccess,
  ) {
    this.assertHasContent(input);
    const connected: string[] = await this.collaboration.handleYjsEvent(
      'getConnectedUserIds',
      `page.${page.id}`,
      undefined,
      true,
    );
    if (connected?.length > 0) {
      throw new BadRequestException(
        'A página está aberta no Dogy. Para não perder o que alguém escreve agora, peça para fechar a página, ou use trocar_trecho ou acrescentar_no_fim.',
      );
    }
    const content = await this.currentContent(page);
    if (input.revisao !== pageRevision(editableDocument(content))) {
      throw new BadRequestException(STALE);
    }
    await this.assertSurvivesMarkdown(content, user.id);
    return content;
  }

  private toDocument(markdown: string, userId: string): Promise<JSONContent> {
    return this.pageService.parseProsemirrorContent(
      markdown,
      'markdown',
      userId,
    );
  }

  private async toCleanDocument(
    markdown: string,
    { user }: TokenAccess,
    current?: JSONContent,
  ) {
    const document = await this.toDocument(markdown, user.id);
    assertFits(document);
    return withoutExternalContent(document, {
      appUrl: this.environment.getAppUrl(),
      userId: user.id,
      current,
    });
  }

  /** The block that has this text, when it is there only once. */
  private locate(content: JSONContent, text?: string) {
    if (!text) {
      throw new BadRequestException('Informe o texto_antigo que vai mudar.');
    }
    const refs: string[] = [];
    for (const { ref, node, path } of computeBlockRefs(
      editableDocument(content),
    ).byRef.values()) {
      if (path.length > 1) continue;
      for (const run of editableTextRuns(node)) {
        refs.push(...[...literalOffsets(run, text)].map(() => ref));
      }
    }
    if (refs.length === 1) return refs[0];
    throw new BadRequestException(
      refs.length === 0
        ? 'Não achei o texto_antigo. Ele precisa ser igual ao da página, sem marcas de markdown e dentro de um só parágrafo.'
        : `O texto_antigo aparece ${refs.length} vezes. Inclua mais palavras para indicar um só lugar.`,
    );
  }

  /**
   * Markdown cannot hold everything a page can (comments, diagrams, embeds).
   * Rewriting such a page from markdown would lose those parts.
   */
  private async assertSurvivesMarkdown(content: JSONContent, userId: string) {
    const before = countTypes(content);
    const markdown = await pageToText(content, 'markdown', userId);
    const after = countTypes(await this.toDocument(markdown, userId));
    const lost = [...before]
      .filter(
        ([type, count]) =>
          type !== 'paragraph' &&
          type !== 'text' &&
          (after.get(type) ?? 0) < count,
      )
      .map(([type]) => type);
    if (lost.length > 0) {
      throw new BadRequestException(
        `Esta página tem partes que o markdown não guarda (${lost.join(', ')}). Para não perder nada, use trocar_trecho ou acrescentar_no_fim.`,
      );
    }
  }
}
