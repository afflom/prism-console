// Local cold build only. This is not a reviewed workspace revision.
import {measurementInput} from './measurement-images.mjs';
export const image=process.env.PRISM_MEASURE_IMAGE??'measurement-combined';
export const {reviewedChild,reviewedSource}=measurementInput(image);
export const scoped=image!=='measurement-combined';
export const ownerFixed=image==='owner-fixed';
