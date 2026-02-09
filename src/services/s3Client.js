// src/services/s3Client.js
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

const BUCKET = process.env.S3_BUCKET;
const REGION = process.env.AWS_REGION;
const ACCESS_KEY = process.env.AWS_ACCESS_KEY_ID;
const SECRET_KEY = process.env.AWS_SECRET_ACCESS_KEY;
const PREFIX = process.env.S3_PREFIX || "docs";

const s3Enabled =
  !!BUCKET && !!REGION && !!ACCESS_KEY && !!SECRET_KEY;

let s3 = null;
if (s3Enabled) {
  s3 = new S3Client({
    region: REGION,
    credentials: {
      accessKeyId: ACCESS_KEY,
      secretAccessKey: SECRET_KEY,
    },
  });
  console.log("[S3] Enabled for bucket:", BUCKET, "prefix:", PREFIX);
} else {
  console.log("[S3] NOT enabled (missing env). Falling back to local disk.");
}

export function isS3Enabled() {
  return s3Enabled;
}

export function makeKey(name) {
  // e.g. "docs/<name>"
  return `${PREFIX}/${name}`;
}



export async function putJson(key, obj) {
  if (!s3Enabled) throw new Error("S3 not configured");
  const body = Buffer.from(JSON.stringify(obj, null, 2), "utf-8");
  const cmd = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: body,
    ContentType: "application/json",
  });
  await s3.send(cmd);
}



export async function putBinary(key, buffer, contentType = "application/octet-stream") {
  if (!s3Enabled) throw new Error("S3 not configured");
  const cmd = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: buffer,
    ContentType: contentType,
  });
  await s3.send(cmd);
}

async function streamToString(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk instanceof Buffer ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf-8");
}

export async function getJson(key) {
  if (!s3Enabled) throw new Error("S3 not configured");
  const cmd = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  const resp = await s3.send(cmd);
  const txt = await streamToString(resp.Body);
  return JSON.parse(txt);
}
