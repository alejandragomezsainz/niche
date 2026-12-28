// Choosing, shrinking and uploading photos and videos.
// Location data (GPS) is removed from every file before it leaves the phone:
// photos are re-encoded (which drops all EXIF data) and videos are re-encoded without metadata.
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { createVideoPlayer } from 'expo-video';
import { Platform } from 'react-native';
import { cfg } from './config';
import { supabase } from './supabase';

export type Picked = { type: 'photo' | 'video'; uri: string; width: number; height: number; duration?: number | null };

export async function pickMedia(allowVideo: boolean): Promise<Picked | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: allowVideo ? ['images', 'videos'] : ['images'],
    allowsEditing: false,
    quality: 1,
    exif: false,
    videoMaxDuration: cfg.VIDEO_MAX_SECONDS,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  if (a.type === 'video' && a.duration && a.duration / 1000 > cfg.VIDEO_MAX_SECONDS + 0.5) {
    throw new Error(`Videos can be up to ${cfg.VIDEO_MAX_SECONDS} seconds.`);
  }
  return { type: a.type === 'video' ? 'video' : 'photo', uri: a.uri, width: a.width, height: a.height, duration: a.duration };
}

async function shrinkPhoto(uri: string, width: number, height: number, longSide: number = cfg.PHOTO_MAX_LONG_SIDE_PX) {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > longSide) {
    ctx.resize(width >= height ? { width: longSide } : { height: longSide });
  }
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ compress: cfg.PHOTO_JPEG_QUALITY, format: SaveFormat.JPEG });
  return out.uri;
}

async function shrinkVideo(uri: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  const { Video } = await import('react-native-compressor');
  return Video.compress(uri, {
    compressionMethod: 'auto',
    maxSize: cfg.VIDEO_MAX_LONG_SIDE_PX,
    preserveMetadata: false,
  });
}

async function videoThumbnail(uri: string): Promise<string | null> {
  try {
    const player = createVideoPlayer(uri);
    const [thumb] = await player.generateThumbnailsAsync(0.5);
    player.release();
    if (!thumb) return null;
    const img = await ImageManipulator.manipulate(thumb).resize({ width: 640 }).renderAsync();
    return (await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG })).uri;
  } catch {
    return null;
  }
}

async function readBytes(uri: string): Promise<ArrayBuffer> {
  const res = await fetch(uri);
  return res.arrayBuffer();
}

function newName(ext: string) {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
}

async function upload(bucket: string, userId: string, uri: string, contentType: string, ext: string) {
  const path = `${userId}/${newName(ext)}`;
  const body = await readBytes(uri);
  if (body.byteLength > cfg.VIDEO_MAX_MB * 1024 * 1024) throw new Error(`Files can be up to ${cfg.VIDEO_MAX_MB} MB.`);
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: false });
  if (error) throw new Error('The upload did not finish. Please try again.');
  return path;
}

export async function prepareAndUpload(bucket: 'posts' | 'midnight', userId: string, m: Picked) {
  if (m.type === 'photo') {
    const small = await shrinkPhoto(m.uri, m.width, m.height);
    return { media_type: 'photo' as const, media_path: await upload(bucket, userId, small, 'image/jpeg', 'jpg'), thumb_path: null };
  }
  const video = await shrinkVideo(m.uri);
  const thumb = await videoThumbnail(video);
  const media_path = await upload(bucket, userId, video, 'video/mp4', 'mp4');
  const thumb_path = thumb ? await upload(bucket, userId, thumb, 'image/jpeg', 'jpg') : null;
  return { media_type: 'video' as const, media_path, thumb_path };
}

export async function uploadAvatar(userId: string, m: Picked) {
  const small = await shrinkPhoto(m.uri, m.width, m.height, 800);
  return upload('avatars', userId, small, 'image/jpeg', 'jpg');
}

/** Niche Wish item photos (founder only; the server refuses anyone else). */
export async function uploadWishPhoto(userId: string, m: Picked) {
  const small = await shrinkPhoto(m.uri, m.width, m.height, 1400);
  return upload('wish', userId, small, 'image/jpeg', 'jpg');
}
