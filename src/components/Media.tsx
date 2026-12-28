// Shows a private photo or video. Videos start muted and only play when tapped.
import { useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useFileUrl } from '@/lib/files';
import { cfg } from '@/lib/config';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon } from './Icon';

function Video({ uri, poster, style }: { uri: string; poster: string | null; style: StyleProp<ViewStyle> }) {
  const [started, setStarted] = useState<boolean>(cfg.FEED_VIDEO_AUTOPLAY);
  const player = useVideoPlayer(started ? uri : null, (p) => {
    p.loop = true;
    p.muted = false;
    p.play();
  });
  if (!started) {
    return (
      <Pressable onPress={() => setStarted(true)} style={style} accessibilityRole="button" accessibilityLabel="Play video">
        {poster ? <Image source={{ uri: poster }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : null}
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(4,6,15,0.45)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="play" size={22} color="#FFFFFF" />
          </View>
        </View>
      </Pressable>
    );
  }
  return <VideoView player={player} style={style} contentFit="cover" nativeControls allowsPictureInPicture={false} />;
}

export function Media({ bucket, type, path, thumb, style, index = 0, preview }: {
  bucket: 'posts' | 'midnight'; type: 'photo' | 'video'; path: string; thumb?: string | null; style: StyleProp<ViewStyle>;
  index?: number; preview?: boolean;
}) {
  const { c } = useTheme();
  const url = useFileUrl(bucket, preview && type === 'video' ? null : path);
  const thumbUrl = useFileUrl(bucket, thumb ?? null);
  const bg = { backgroundColor: c.tints[index % c.tints.length] };
  if (type === 'video') {
    if (preview) {
      return (
        <View style={[style, bg]}>
          {thumbUrl ? <Image source={{ uri: thumbUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : null}
        </View>
      );
    }
    return <View style={[style, bg]}>{url ? <Video uri={url} poster={thumbUrl} style={{ width: '100%', height: '100%' }} /> : null}</View>;
  }
  return (
    <View style={[style, bg]}>
      {url ? <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} /> : null}
    </View>
  );
}
