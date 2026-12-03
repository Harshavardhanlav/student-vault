import mongoose from "mongoose";
import { GridFSBucket } from "mongodb";

let publicBucket;
let privateBucket;

export function initStorageBuckets() {
  if (!mongoose.connection.db) throw new Error("MongoDB must be connected before GridFS");
  publicBucket = new GridFSBucket(mongoose.connection.db, { bucketName: "academic_resources" });
  privateBucket = new GridFSBucket(mongoose.connection.db, { bucketName: "private_files" });
}

export function getPublicBucket() {
  if (!publicBucket) throw new Error("GridFS public bucket is not initialized");
  return publicBucket;
}

export function getPrivateBucket() {
  if (!privateBucket) throw new Error("GridFS private bucket is not initialized");
  return privateBucket;
}
