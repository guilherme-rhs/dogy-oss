import { BadRequestException } from '@nestjs/common';
import { AttachmentService } from './attachment.service';

let preparedExt = '.png';
jest.mock('../attachment.utils', () => ({
  ...jest.requireActual('../attachment.utils'),
  prepareFile: async () => ({
    fileName: preparedExt === '.svg' ? 'diagram.drawio.svg' : `a${preparedExt}`,
    fileExtension: preparedExt,
    mimeType: 'x/y',
    fileSize: 0,
    multiPartFile: {},
  }),
}));
jest.mock('../../../common/helpers', () => ({
  ...jest.requireActual('../../../common/helpers'),
  streamMultipartFile: jest.fn(async (_file, upload) => {
    await upload('stream');
    return 42;
  }),
}));

const WORKSPACE_ID = 'ws';
const OLD_ID = 'old-1';
const NEW_ID = 'new-1';

const source = (id: string, ext: string, extra = {}) => ({
  id,
  type: 'file',
  diagramType: null,
  filePath: `${WORKSPACE_ID}/files/${id}/a${ext}`,
  fileName: `a${ext}`,
  fileSize: 10,
  mimeType: 'x/y',
  fileExt: ext,
  creatorId: 'creator-1',
  workspaceId: WORKSPACE_ID,
  pageId: null,
  templateId: 'tpl-1',
  ...extra,
});

describe('AttachmentService template files', () => {
  const storage = { copy: jest.fn(), delete: jest.fn(), upload: jest.fn() };
  const repo = {
    findById: jest.fn(),
    findByTemplateId: jest.fn(),
    insertAttachment: jest.fn(),
    updateAttachment: jest.fn(),
    deleteAttachmentById: jest.fn(),
  };
  const queue = { add: jest.fn() };
  let service: AttachmentService;

  beforeEach(() => {
    jest.clearAllMocks();
    preparedExt = '.png';
    for (const fn of [storage.copy, storage.delete, storage.upload, queue.add])
      fn.mockReset();
    for (const fn of Object.values(repo)) fn.mockReset();
    storage.copy.mockResolvedValue(undefined);
    storage.delete.mockResolvedValue(undefined);
    storage.upload.mockResolvedValue(undefined);
    repo.insertAttachment.mockImplementation(async (row) => row);
    repo.updateAttachment.mockImplementation(async (row, id) => ({
      ...row,
      id,
      fileExt: preparedExt,
    }));
    service = new AttachmentService(
      storage as any,
      repo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      queue as any,
      {} as any,
    );
  });

  describe('handleDeleteTemplateAttachments', () => {
    it('deletes every file and row, surviving a storage failure', async () => {
      repo.findByTemplateId.mockResolvedValue([
        source('a1', '.png'),
        source('a2', '.png'),
      ]);
      storage.delete.mockRejectedValueOnce(new Error('boom'));

      await service.handleDeleteTemplateAttachments('tpl-1');

      expect(repo.findByTemplateId).toHaveBeenCalledWith('tpl-1');
      expect(storage.delete).toHaveBeenCalledTimes(2);
      expect(repo.deleteAttachmentById).toHaveBeenCalledTimes(1);
      expect(repo.deleteAttachmentById).toHaveBeenCalledWith('a2');
    });
  });

  describe('uploadFile owner check', () => {
    const diagram = (extra = {}) =>
      source(OLD_ID, '.svg', {
        fileName: 'diagram.drawio.svg',
        diagramType: 'drawio',
        ...extra,
      });
    beforeEach(() => {
      preparedExt = '.svg';
    });

    const upload = (opts: object) =>
      service.uploadFile({
        filePromise: Promise.resolve({} as any),
        spaceId: 'space-1',
        userId: 'user-1',
        workspaceId: WORKSPACE_ID,
        previousAttachmentId: OLD_ID,
        diagramType: 'drawio',
        ...opts,
      });

    it('refuses to overwrite a file owned by another template', async () => {
      repo.findById.mockResolvedValue(diagram({ templateId: 'tpl-1' }));

      await expect(upload({ templateId: 'tpl-2' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('refuses to overwrite a page file from a template', async () => {
      repo.findById.mockResolvedValue(
        diagram({ templateId: null, pageId: 'page-1' }),
      );

      await expect(upload({ templateId: 'tpl-1' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(storage.upload).not.toHaveBeenCalled();
    });

    it('refuses to overwrite a template file from a page', async () => {
      repo.findById.mockResolvedValue(diagram());

      await expect(upload({ pageId: 'page-1' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('creates a new diagram revision when the owner matches', async () => {
      repo.findById.mockResolvedValue(diagram());

      await upload({ templateId: 'tpl-1' });

      expect(storage.upload).toHaveBeenCalledTimes(1);
      expect(repo.updateAttachment).not.toHaveBeenCalled();
      expect(repo.insertAttachment).toHaveBeenCalledWith(
        expect.objectContaining({ fileSize: 42, diagramId: OLD_ID }), undefined,
      );
    });

    it('stores new rows with the template and does not queue indexing', async () => {
      preparedExt = '.pdf';
      repo.findById.mockResolvedValue(null);
      const { attachment } = await service.uploadFile({
        filePromise: Promise.resolve({} as any),
        spaceId: 'space-1',
        userId: 'user-1',
        workspaceId: WORKSPACE_ID,
        templateId: 'tpl-1',
      });

      expect(repo.insertAttachment).toHaveBeenCalledWith(
        expect.objectContaining({ templateId: 'tpl-1' }),
        undefined,
      );
      expect(attachment.fileExt).toBe('.pdf');
      expect(queue.add).not.toHaveBeenCalled();
    });
  });
});
