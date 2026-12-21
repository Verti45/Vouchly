import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const R2_PREFIX = "r2:";

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME &&
      process.env.R2_PUBLIC_URL
  );
}

let cachedClient: S3Client | null = null;

function getR2Client(): S3Client {
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: process.env.R2_ENDPOINT!,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }
  return cachedClient;
}

export async function createR2PresignedUploadUrl(
  objectKey: string,
  contentType: string,
  expiresIn = 900
): Promise<{ signedUrl: string; mediaPath: string; publicUrl: string }> {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME!,
    Key: objectKey,
    ContentType: contentType,
  });

  const signedUrl = await getSignedUrl(client, command, { expiresIn });
  return {
    signedUrl,
    mediaPath: `${R2_PREFIX}${objectKey}`,
    publicUrl: getR2PublicUrl(objectKey),
  };
}

export function isR2MediaPath(mediaPath: string): boolean {
  return mediaPath.startsWith(R2_PREFIX);
}

export function getR2PublicUrl(mediaPathOrKey: string): string {
  const key = mediaPathOrKey.startsWith(R2_PREFIX)
    ? mediaPathOrKey.slice(R2_PREFIX.length)
    : mediaPathOrKey;
  const base = (process.env.R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
  return `${base}/${key}`;
}

export async function uploadBufferToR2(
  objectKey: string,
  body: Buffer | Uint8Array,
  contentType: string,
  cacheControl = "public, max-age=31536000, immutable"
): Promise<{ mediaPath: string; publicUrl: string }> {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: process.env.R2_BUCKET_NAME!,
    Key: objectKey,
    Body: body,
    ContentType: contentType,
    CacheControl: cacheControl,
  });

  await client.send(command);
  return {
    mediaPath: `${R2_PREFIX}${objectKey}`,
    publicUrl: getR2PublicUrl(objectKey),
  };
}
