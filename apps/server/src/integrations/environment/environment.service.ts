import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ms, { StringValue } from 'ms';

@Injectable()
export class EnvironmentService {
  constructor(private configService: ConfigService) {}

  getNodeEnv(): string {
    return this.getConfigValue('NODE_ENV', 'development');
  }

  isDevelopment(): boolean {
    return this.getNodeEnv() === 'development';
  }

  getAppUrl(): string {
    const rawUrl =
      this.getConfigValue('APP_URL') || `http://localhost:${this.getPort()}`;

    const { origin } = new URL(rawUrl);
    return origin;
  }

  isHttps(): boolean {
    const appUrl = this.getConfigValue('APP_URL');
    try {
      const url = new URL(appUrl);
      return url.protocol === 'https:';
    } catch (error) {
      return false;
    }
  }

  getPort(): number {
    return parseInt(this.getConfigValue('PORT', '3000'));
  }

  getAppSecret(): string {
    return this.getConfigValue('APP_SECRET');
  }

  getDatabaseURL(): string {
    return this.getConfigValue('DATABASE_URL');
  }

  getDatabaseMaxPool(): number {
    return parseInt(this.getConfigValue('DATABASE_MAX_POOL', '10'));
  }

  getRedisUrl(): string {
    return this.getConfigValue('REDIS_URL', 'redis://localhost:6379');
  }

  getJwtTokenExpiresIn(): string {
    return this.getConfigValue('JWT_TOKEN_EXPIRES_IN', '90d');
  }

  getCookieExpiresIn(): Date {
    const expiresInStr = this.getJwtTokenExpiresIn();
    let msUntilExpiry: number;
    try {
      msUntilExpiry = ms(expiresInStr as StringValue);
    } catch (err) {
      msUntilExpiry = ms('90d');
    }
    return new Date(Date.now() + msUntilExpiry);
  }

  // how long after an edit a page version is saved, at least a minute
  getPageHistoryInterval(): number {
    let interval: number;
    try {
      interval = ms(
        this.configService.get<string>(
          'PAGE_HISTORY_INTERVAL',
          '5m',
        ) as StringValue,
      );
    } catch (err) {
      interval = NaN;
    }
    if (!Number.isFinite(interval)) return ms('5m');
    return Math.max(interval, ms('1m'));
  }

  getStorageDriver(): string {
    return this.getConfigValue('STORAGE_DRIVER', 'local');
  }

  getFileUploadSizeLimit(): string {
    return this.getConfigValue('FILE_UPLOAD_SIZE_LIMIT', '50mb');
  }

  getFileImportSizeLimit(): string {
    return this.getConfigValue('FILE_IMPORT_SIZE_LIMIT', '200mb');
  }

  getAwsS3AccessKeyId(): string {
    return this.getConfigValue('AWS_S3_ACCESS_KEY_ID');
  }

  getAwsS3SecretAccessKey(): string {
    return this.getConfigValue('AWS_S3_SECRET_ACCESS_KEY');
  }

  getAwsS3Region(): string {
    return this.getConfigValue('AWS_S3_REGION');
  }

  getAwsS3Bucket(): string {
    return this.getConfigValue('AWS_S3_BUCKET');
  }

  getAwsS3Endpoint(): string {
    return this.getConfigValue('AWS_S3_ENDPOINT');
  }

  getAwsS3ForcePathStyle(): boolean {
    const forcePathStyle = this.getConfigValue(
      'AWS_S3_FORCE_PATH_STYLE',
      'false',
    ).toLowerCase();
    return forcePathStyle === 'true';
  }

  getAwsS3Url(): string {
    return this.getConfigValue('AWS_S3_URL');
  }

  getAzureStorageAccountName(): string {
    return this.getConfigValue('AZURE_STORAGE_ACCOUNT_NAME');
  }

  getAzureStorageContainer(): string {
    return this.getConfigValue('AZURE_STORAGE_CONTAINER');
  }

  getAzureStorageAccountKey(): string {
    return this.getConfigValue('AZURE_STORAGE_ACCOUNT_KEY');
  }

  getAzureStorageEndpoint(): string {
    return this.getConfigValue('AZURE_STORAGE_ENDPOINT');
  }

  getAzureStorageUrl(): string {
    return this.getConfigValue('AZURE_STORAGE_URL');
  }

  getMailDriver(): string {
    return this.getConfigValue('MAIL_DRIVER', 'log');
  }

  getMailFromAddress(): string {
    return this.getConfigValue('MAIL_FROM_ADDRESS');
  }

  getMailFromName(): string {
    return this.getConfigValue('MAIL_FROM_NAME', 'Dogy');
  }

  getMailBlockedRecipientDomains(): string[] {
    const raw = this.getConfigValue('MAIL_BLOCKED_RECIPIENT_DOMAINS', '');
    return raw
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
  }

  getSmtpHost(): string {
    return this.getConfigValue('SMTP_HOST');
  }

  getSmtpPort(): number {
    return parseInt(this.getConfigValue('SMTP_PORT'));
  }

  getSmtpSecure(): boolean {
    const secure = this.getConfigValue('SMTP_SECURE', 'false').toLowerCase();
    return secure === 'true';
  }

  getSmtpIgnoreTLS(): boolean {
    const ignoretls = this.getConfigValue(
      'SMTP_IGNORETLS',
      'false',
    ).toLowerCase();
    return ignoretls === 'true';
  }

  getSmtpUsername(): string {
    return this.getConfigValue('SMTP_USERNAME');
  }

  getSmtpPassword(): string {
    return this.getConfigValue('SMTP_PASSWORD');
  }

  getPostmarkToken(): string {
    return this.getConfigValue('POSTMARK_TOKEN');
  }

  getDrawioUrl(): string {
    return this.getConfigValue('DRAWIO_URL');
  }

  getUnsplashAccessKey(): string | undefined {
    return (
      this.configService.get<string>('UNSPLASH_ACCESS_KEY')?.trim() || undefined
    );
  }

  getCollabUrl(): string {
    return this.getConfigValue('COLLAB_URL');
  }

  isCollabDisableRedis(): boolean {
    const isStandalone = this.getConfigValue(
      'COLLAB_DISABLE_REDIS',
      'false',
    ).toLowerCase();
    return isStandalone === 'true';
  }

  isDisableHtmlBlocks(): boolean {
    const disable = this.getConfigValue(
      'DISABLE_HTML_BLOCKS',
      'false',
    ).toLowerCase();
    return !this.isBetaHtmlBlocks() || disable === 'true';
  }

  isDisableLinkPreviews(): boolean {
    const disable = this.getConfigValue(
      'DISABLE_LINK_PREVIEWS',
      'false',
    ).toLowerCase();
    return disable === 'true';
  }

  isBetaPublicSpaces(): boolean {
    const enabled = this.getConfigValue(
      'BETA_PUBLIC_SPACES',
      'false',
    ).toLowerCase();
    return enabled === 'true';
  }

  getHtmlBlocksSandbox(): string {
    return this.getConfigValue('HTML_BLOCKS_SANDBOX', '');
  }

  isBetaHtmlBlocks(): boolean {
    const enabled = this.getConfigValue(
      'BETA_HTML_BLOCKS',
      'false',
    ).toLowerCase();
    return enabled === 'true';
  }

  isIframeEmbedAllowed(): boolean {
    const allowed = this.getConfigValue(
      'IFRAME_EMBED_ALLOWED',
      'false',
    ).toLowerCase();
    return allowed === 'true';
  }

  getIframeAllowedOrigins(): string[] {
    return this.getList('IFRAME_ALLOWED_ORIGINS');
  }

  /** Whole https addresses that may receive the access of an AI program. */
  getMcpReturnAddresses(): string[] {
    return this.getList('MCP_RETURN_ADDRESSES');
  }

  private getList(key: string): string[] {
    return this.getConfigValue(key, '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  getAllowedPrivateNetworks(): string {
    return this.getConfigValue('ALLOWED_PRIVATE_NETWORKS', 'none');
  }

  private getConfigValue(key: string, defaultValue?: string): string {
    return this.configService.get<string>(key) || defaultValue;
  }
}
