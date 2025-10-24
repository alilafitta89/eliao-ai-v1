
export type ToolFunction = 'OUTFIT_TRANSFER' | 'MULTI_ANGLE' | 'FACE_ENHANCE' | 'SKETCH_TO_REAL' | 'IMAGE_GENERATION' | 'CLOTHING_MASK' | 'PAINT_EDIT';

export interface ClothingItem {
    id: number;
    image: string | null;
    description: string;
}
