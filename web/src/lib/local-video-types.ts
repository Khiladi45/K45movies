export type LocalTrack = { index: number; label: string; language: string; codec: string; default: boolean; supported: boolean };
export type LocalVideo = { id: string; name: string; folder: string; size: number; modified: number };
export type LocalMetadata = {
  duration: number; width: number; height: number; videoCodec: string;
  audio: LocalTrack[]; subtitles: LocalTrack[];
};
export type LocalVideoInfo = LocalVideo & LocalMetadata & { direct: boolean; defaultAudio: number; externalSubtitles: { id: string; label: string }[] };
