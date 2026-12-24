import type { CameraState } from '../../shared/interfaces/platform';

/** 摄像头各状态给玩家看的说明；null 表示画面正常。 */
export const CAMERA_TEXT: Record<CameraState, string | null> = {
  idle: '正在准备摄像头…',
  requesting_permission: '请在弹出的窗口中允许使用摄像头',
  opening: '正在打开摄像头…',
  recovering: '摄像头中断，正在自动恢复…',
  streaming: null,
  permission_denied: '没有摄像头权限，请在电视的应用权限管理中允许本应用使用相机',
  no_camera: '没有找到可用的摄像头，请检查摄像头是否装好、滑盖是否打开',
  error: '摄像头无法使用',
};

export const isCameraFailure = (s: CameraState): boolean =>
  s === 'permission_denied' || s === 'no_camera' || s === 'error';
