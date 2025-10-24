
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import { ToolFunction, ClothingItem } from './types';
import Panel from './components/Panel';
import Button from './components/Button';
import ImageUpload from './components/ImageUpload';
import SunIcon from './components/icons/SunIcon';
import MoonIcon from './components/icons/MoonIcon';
import DrawWorkspace from './components/DrawWorkspace';

const functionTools: { id: ToolFunction; label: string }[] = [
    { id: 'OUTFIT_TRANSFER', label: 'تغيير الملابس' },
    { id: 'IMAGE_GENERATION', label: 'صناعة صورة' },
    { id: 'CLOTHING_MASK', label: 'عزل الملابس' },
    { id: 'MULTI_ANGLE', label: 'توليد زوايا متعددة' },
    { id: 'FACE_ENHANCE', label: 'تحسين الوجه' },
    { id: 'SKETCH_TO_REAL', label: 'تحويل رسمة إلى صورة حقيقية' },
    { id: 'PAINT_EDIT', label: 'رسم (Draw Mode)' },
];

const aspectRatios: { id: string; label: string }[] = [
    { id: 'ORIGINAL', label: 'نسبة الصورة الأصلية' },
    { id: 'SQUARE', label: 'مربع (1:1)' },
    { id: 'LANDSCAPE', label: 'أفقي (16:9)' },
    { id: 'PORTRAIT', label: 'عمودي (9:16)' },
    { id: 'WIDE', label: 'عريض (4:3)' },
    { id: 'TALL', label: 'طويل (3:4)' },
    { id: 'ULTRA_TALL', label: 'طويل جداً (1:2)' },
];

const aspectRatioMap: { [key: string]: string } = {
    SQUARE: '1:1',
    LANDSCAPE: '16:9',
    PORTRAIT: '9:16',
    WIDE: '4:3',
    TALL: '3:4',
    ULTRA_TALL: '1:2',
};

const presetAngles = [
    { id: 'front', label: 'امامية', prompt: 'صورة للشخص من زاوية أمامية مباشرة' },
    { id: 'side', label: 'جانبية', prompt: 'صورة للشخص من زاوية جانبية' },
    { id: 'front_3_4', label: 'زاوية 3/4 امامية', prompt: 'صورة للشخص من زاوية ثلاثة أرباع أمامية' },
    { id: 'back_3_4', label: 'زاوية 3/4 خلفية', prompt: 'صورة للشخص من زاوية ثلاثة أرباع خلفية' },
    { id: 'back', label: 'خلفية بالكامل', prompt: 'صورة للشخص من الخلف بشكل كامل' },
];

// Helper function to find the greatest common divisor
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

// Define the shape of the ref handle for DrawWorkspace
interface DrawWorkspaceHandle {
    exportData: () => Promise<{ mask: string | null; description: string }>;
}


const App: React.FC = () => {
    const [theme, setTheme] = useState<'light' | 'dark'>('dark');
    const [activeFunction, setActiveFunction] = useState<ToolFunction>('OUTFIT_TRANSFER');
    const [originalImages, setOriginalImages] = useState<string[]>([]);
    const [clothingItems, setClothingItems] = useState<ClothingItem[]>([]);
    const [sketchImage, setSketchImage] = useState<string | null>(null);
    const [styleImages, setStyleImages] = useState<string[]>([]);
    const [backgroundImage, setBackgroundImage] = useState<string | null>(null);
    const [faceReferenceImage, setFaceReferenceImage] = useState<string | null>(null);
    const [imageGenStyleImage, setImageGenStyleImage] = useState<string | null>(null);
    const [textInput, setTextInput] = useState('');
    const [aspectRatio, setAspectRatio] = useState<string>('SQUARE');
    const [originalImageAspectRatio, setOriginalImageAspectRatio] = useState<string | null>(null);
    const [resultImages, setResultImages] = useState<string[]>([]);
    const [numberOfImages, setNumberOfImages] = useState<number>(1);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [draggedItemId, setDraggedItemId] = useState<number | null>(null);
    const [dragOverItemId, setDragOverItemId] = useState<number | null>(null);
    const [backgroundInfluence, setBackgroundInfluence] = useState<number>(100);
    const [selectedAngle, setSelectedAngle] = useState<string | null>(null);
    const [isUpscalingEnabled, setIsUpscalingEnabled] = useState(true);
    const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
    
    const originalImageInputRef = useRef<HTMLInputElement>(null);
    const drawWorkspaceRef = useRef<DrawWorkspaceHandle>(null);
    
    useEffect(() => {
        if (theme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    }, [theme]);

    const toggleTheme = () => {
        setTheme(prevTheme => (prevTheme === 'light' ? 'dark' : 'light'));
    };

    const handleFunctionChange = (toolId: ToolFunction) => {
        setActiveFunction(toolId);
        if (toolId !== 'MULTI_ANGLE') {
            setSelectedAngle(null);
        }
    };

    const fileToBase64 = (file: File): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = error => reject(error);
        });
    };
    
    const handleSingleImageUpload = async (file: File, setImage: React.Dispatch<React.SetStateAction<string | null>>) => {
        const base64 = await fileToBase64(file);
        setImage(base64);
    };

    const handleOriginalImagesUpload = async (files: File[]) => {
        const newImages = await Promise.all(
            files.map(file => fileToBase64(file))
        );

        if (originalImages.length === 0 && newImages.length > 0) {
            const img = new Image();
            img.onload = () => {
                const w = img.naturalWidth;
                const h = img.naturalHeight;
                if (w > 0 && h > 0) {
                    const divisor = gcd(w, h);
                    setOriginalImageAspectRatio(`${w / divisor}:${h / divisor}`);
                    setAspectRatio('ORIGINAL');
                } else {
                    setOriginalImageAspectRatio(null);
                }
            };
            img.onerror = () => {
                setOriginalImageAspectRatio(null);
            };
            img.src = newImages[0];
        }
        setOriginalImages(prev => [...prev, ...newImages]);
    };

    const removeOriginalImage = (indexToRemove: number) => {
        setOriginalImages(prev => {
            const newImages = prev.filter((_, index) => index !== indexToRemove);
            
            if (newImages.length === 0) {
                setOriginalImageAspectRatio(null);
                setAspectRatio('SQUARE');
            } else if (indexToRemove === 0) {
                const img = new Image();
                img.onload = () => {
                    const w = img.naturalWidth;
                    const h = img.naturalHeight;
                    if (w > 0 && h > 0) {
                        const divisor = gcd(w, h);
                        setOriginalImageAspectRatio(`${w / divisor}:${h / divisor}`);
                    } else {
                        setOriginalImageAspectRatio(null);
                    }
                };
                img.onerror = () => {
                    setOriginalImageAspectRatio(null);
                };
                img.src = newImages[0];
            }
            return newImages;
        });
    };

    const handleMultipleClothingImageUpload = async (files: File[]) => {
        const newItems = await Promise.all(
            files.map(async file => ({
                id: Date.now() + Math.random(),
                image: await fileToBase64(file),
                description: '',
            }))
        );
        setClothingItems(prev => [...prev, ...newItems]);
    };
    
    const handleClothingDescriptionChange = (description: string, id: number) => {
        setClothingItems(items => items.map(item => item.id === id ? { ...item, description } : item));
    };

    const removeClothingItem = (id: number) => {
        setClothingItems(items => items.filter(item => item.id !== id));
    };

    const handleStyleImageUpload = async (files: File[]) => {
        const newImages = await Promise.all(
            files.map(file => fileToBase64(file))
        );
        setStyleImages(prev => [...prev, ...newImages]);
    };

    const removeStyleImage = (indexToRemove: number) => {
        setStyleImages(prev => prev.filter((_, index) => index !== indexToRemove));
    };

    const handleSketchImageUpload = (files: File[]) => {
        if (files[0]) handleSingleImageUpload(files[0], setSketchImage);
    };

    const handleBackgroundImageUpload = (files: File[]) => {
        if (files[0]) handleSingleImageUpload(files[0], setBackgroundImage);
    };

    const handleFaceReferenceImageUpload = (files: File[]) => {
        if (files[0]) handleSingleImageUpload(files[0], setFaceReferenceImage);
    };

    const handleImageGenStyleImageUpload = (files: File[]) => {
        if (files[0]) handleSingleImageUpload(files[0], setImageGenStyleImage);
    };
    
    const handleDragStart = (id: number) => {
        setDraggedItemId(id);
    };

    const handleDragOver = (e: React.DragEvent, id: number) => {
        e.preventDefault();
        if (id !== dragOverItemId) {
            setDragOverItemId(id);
        }
    };

    const handleDrop = (id: number) => {
        if (draggedItemId === null || draggedItemId === id) {
            setDraggedItemId(null);
            setDragOverItemId(null);
            return;
        }
        
        const itemsCopy = [...clothingItems];
        const draggedItemIndex = itemsCopy.findIndex(item => item.id === draggedItemId);
        const targetItemIndex = itemsCopy.findIndex(item => item.id === id);

        if (draggedItemIndex !== -1 && targetItemIndex !== -1) {
            const [draggedItem] = itemsCopy.splice(draggedItemIndex, 1);
            itemsCopy.splice(targetItemIndex, 0, draggedItem);
            setClothingItems(itemsCopy);
        }

        setDraggedItemId(null);
        setDragOverItemId(null);
    };

    const handleDragLeave = () => {
        setDragOverItemId(null);
    };

    const handleDragEnd = () => {
        setDraggedItemId(null);
        setDragOverItemId(null);
    };

    const handleStartExecution = async () => {
        setError(null);
        setResultImages([]);

        if (!process.env.API_KEY) {
            setError("API key not configured.");
            return;
        }
        
        const isSketch = activeFunction === 'SKETCH_TO_REAL';
        const isPaint = activeFunction === 'PAINT_EDIT';

        if (originalImages.length === 0 && !isSketch) {
            setError('الرجاء رفع صورة أصلية أولاً.');
            return;
        }
        if (isSketch && !sketchImage) {
            setError('الرجاء رفع رسمة أولاً.');
            return;
        }

        let paintData = { mask: null, description: '' };
        if (isPaint && drawWorkspaceRef.current) {
            paintData = await drawWorkspaceRef.current.exportData();
            if (!paintData.mask) {
                setError("الرجاء الرسم على الصورة لتحديد المنطقة المراد تعديلها.");
                return;
            }
        }
        
        executeGeneration(paintData.mask, paintData.description);
    };

    const executeGeneration = useCallback(async (paintMask: string | null = null, paintDescription: string = '') => {
        setIsLoading(true);
        setError(null);
        setResultImages([]);
        setLoadingMessage('الرجاء الانتظار، جارِ تحضير الصورة...');

        try {
            if (activeFunction === 'OUTFIT_TRANSFER' && clothingItems.length === 0) {
                throw new Error('الرجاء رفع صورة ملابس واحدة على الأقل.');
            }
            if (activeFunction === 'SKETCH_TO_REAL' && !sketchImage && styleImages.length === 0) {
                throw new Error('الرجاء رفع صورة الرسمة أو صور مرجعية للستايل.');
            }

            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            const parts: any[] = [];
            let promptText = ``;

            // Common prompt rules
            let selectedAspectRatio = aspectRatioMap[aspectRatio];
            if (aspectRatio === 'ORIGINAL') {
                selectedAspectRatio = originalImageAspectRatio || '1:1';
            }
            
            const aspectRatioRule = `CRITICAL INSTRUCTION: The final output image's aspect ratio MUST be exactly ${selectedAspectRatio}. This is a non-negotiable requirement of the highest priority. Do not default to a square or any other ratio. The entire composition, including background extension and subject placement, must adhere to this ${selectedAspectRatio} frame.`;

            const baseRules = `
**CRITICAL IDENTITY PRESERVATION PROTOCOL (TOP PRIORITY):**

1.  **Exclusive Identity Source:** The provided original image(s) are the **sole and exclusive source** for the person's identity. You must perform a detailed feature extraction pass on these images before any generation begins. If multiple images are provided, merge their details to form a single, composite, and consistent identity reference for the same person.
2.  **Facial & Body Data Extraction:** From the original images, you MUST analyze, register, and lock the following features:
    *   **Facial Geometry:** All facial landmarks (eyes, nose, mouth, jawline, cheekbone structure), skin tone, texture, eyebrow shape, and hairline.
    *   **Body Proportions:** Full body shape, height, limb lengths, shoulder-to-hip ratio, posture, and unique physical characteristics.
3.  **Strict Reconstruction Mandate:** During generation, you are required to **perfectly reconstruct** the person using **only** the extracted feature data. A minimum of 99.8% similarity is required. There must be **zero variation** from the original person's identity.
4.  **Forbidden Actions:**
    *   You are strictly forbidden from using any pre-trained, generic, or fallback models for faces or bodies.
    *   You MUST disable any automatic beautification, reshaping, or stylization of the person's face or body unless explicitly requested by the user in the text prompt.
5.  **Synthetic Reconstruction for Missing Data:** If a new pose or angle is requested, you must synthetically reconstruct the person's appearance from the locked 3D facial and body data you extracted. Do not generate from generic datasets.
6.  **Final Verification:** Before rendering the final image, you must cross-match the generated person against the locked identity map to ensure perfect identity preservation.

This protocol is the highest priority directive. All other instructions (outfit changes, background, style) are secondary and must be executed *after* the person's identity has been perfectly and unalterably reconstructed. Maintain consistent lighting from the original image. Ensure realism, perspective, and natural physics. Do not crop the main subject (the person) unnaturally to fit the new aspect ratio; intelligently extend or adjust the background.
${aspectRatioRule}`;

            if (activeFunction !== 'SKETCH_TO_REAL' && originalImages.length > 0) {
                originalImages.forEach(img => {
                    parts.push({ inlineData: { mimeType: 'image/jpeg', data: img.split(',')[1] } });
                });
            }

            switch (activeFunction) {
                case 'OUTFIT_TRANSFER':
                    promptText = `Your primary task is a complete outfit replacement. The first image(s) is/are the person. You must completely and entirely remove all original clothing from the person and replace it with the new clothing items provided in the subsequent images and descriptions. The new outfit must be seamlessly and realistically adapted to the person's pose and body shape, including all necessary folds, shadows, and lighting to create a photorealistic result. Do not leave any part of the original outfit visible. ${baseRules}\nUser instructions for overall style: ${textInput}`;
                    clothingItems.forEach(item => {
                        if (item.image) {
                           parts.push({ inlineData: { mimeType: 'image/jpeg', data: item.image.split(',')[1] } });
                           if (item.description) {
                               parts.push({ text: `Clothing description: ${item.description}` });
                           }
                        }
                    });
                    break;

                case 'IMAGE_GENERATION':
                    promptText = `Your task is to generate a new, highly detailed, and cohesive image by combining elements from several reference images.
                    1. Person Identity and Pose: The primary reference(s) for the person is/are the very first image(s) provided. You MUST use this person's exact face, body shape, and pose as the foundation of the new image. Do not alter their identity.
                    2. Clothing: The person must be dressed in the clothing items provided in the subsequent images. Completely replace any original clothing with the new attire, ensuring it fits the person's pose and body realistically. Use any accompanying text descriptions to guide the clothing application.
                    3. Background/Environment: Place the person within the scene provided in the background reference image. The integration must be seamless, with correct lighting, shadows, and perspective. CRITICAL: The influence and dominance of this background on the final scene must be exactly ${backgroundInfluence}%. A value of 100% means the background should be fully and clearly rendered. A lower value means it should be more subtle or artistically blended.
                    4. Face Reconstruction: Use the dedicated "face reference" image to reconstruct the person's face with the highest possible fidelity. Pay close attention to details like skin texture, eye color, and unique facial features to ensure a perfect match.
                    5. Artistic Style: The final image's overall aesthetic, including color grading, lighting style, texture, and mood, must be adopted from the "style reference" image.
                    Combine all these elements into a single, photorealistic, and harmonious final image. ${baseRules}\nUser instructions for overall style: ${textInput}`;
                    
                    clothingItems.forEach(item => {
                        if (item.image) {
                           parts.push({ inlineData: { mimeType: 'image/jpeg', data: item.image.split(',')[1] } });
                           if (item.description) {
                               parts.push({ text: `Clothing description: ${item.description}` });
                           }
                        }
                    });
                    if (backgroundImage) parts.push({ inlineData: { mimeType: 'image/jpeg', data: backgroundImage.split(',')[1] } });
                    if (faceReferenceImage) parts.push({ inlineData: { mimeType: 'image/jpeg', data: faceReferenceImage.split(',')[1] } });
                    if (imageGenStyleImage) parts.push({ inlineData: { mimeType: 'image/jpeg', data: imageGenStyleImage.split(',')[1] } });
                    break;
                
                case 'CLOTHING_MASK':
                    promptText = `**CRITICAL MASKING INSTRUCTION: CLOTHING & ACCESSORY ISOLATION**
Your sole task is to perform a high-precision image segmentation and generate a clean "clothing mask". Analyze the provided image(s) and create a new image based on these strict rules:
1.  **Segmentation Target:** Identify and segment **only** the following items: all visible garments (clothes), hijabs, and accessories (e.g., jewelry, belts, glasses, scarves, hats, bags).
2.  **Mask Generation Rule:**
    *   **Keep:** Every pixel belonging to the segmented clothing, hijab, and accessories MUST remain fully visible, retaining its original color, texture, and detail.
    *   **Remove (Turn to White):** Every other pixel—including the person's face, hair, skin, the background, and any non-accessory objects—MUST be rendered as pure, uniform white (#FFFFFF).
3.  **Mandatory Quality Standards:**
    *   **Edge Precision:** The mask boundaries must be perfectly clean and sharp, following the exact silhouette of the fabric and accessories. There must be zero bleeding of color onto the white areas.
    *   **Detail Preservation:** Preserve all fine details, such as fabric folds, patterns, textures, and thin elements like chains or straps.
    *   **Transparency:** Correctly handle semi-transparent materials like lace or mesh.
    *   **Neutralization:** Completely neutralize all shadows and lighting variations on the areas that are turned white. They must be a flat white color.
4.  **Forbidden Actions:**
    *   Do NOT perform any beautification, facial reconstruction, or any other aesthetic alteration.
    *   Do NOT alter the colors or shapes of the clothing and accessories.
The final output MUST be a high-fidelity mask image where only the clothing and accessories are visible against a pure white background.
${aspectRatioRule}`;
                    break;

                case 'MULTI_ANGLE':
                    promptText = `Generate a new image of the person from a different angle or pose as described: "${textInput}". Preserve their identity, clothing, and body shape exactly. ${baseRules}`;
                    break;
                
                case 'FACE_ENHANCE':
                    promptText = `Automatically detect the face in the image and generate a high-resolution, hyper-realistic close-up portrait (face and neck). Enhance details like skin pores, hair strands, and eye reflections. ${baseRules}`;
                    break;
                
                case 'SKETCH_TO_REAL':
                    const sketchBaseRules = `Ensure realism, perspective, and natural physics. ${aspectRatioRule}`;
                    promptText = `Generate a photorealistic image.`;
                    if (sketchImage) {
                         promptText += ` Use the provided line-art/sketch image as the primary guide for pose and composition.`;
                    }
                    if (styleImages.length > 0) {
                        promptText += ` Use the subsequent images as style references for textures, colors, and overall aesthetic.`;
                    }
                    promptText += ` Use the following text to describe the desired final image, including style, environment, lighting, and mood: "${textInput}". ${sketchBaseRules}`;
                    
                    if (sketchImage) {
                        parts.push({ inlineData: { mimeType: 'image/jpeg', data: sketchImage.split(',')[1] } });
                    }
                    styleImages.forEach(img => {
                        parts.push({ inlineData: { mimeType: 'image/jpeg', data: img.split(',')[1] } });
                    });
                    break;
                
                case 'PAINT_EDIT':
                    promptText = `CRITICAL INSTRUCTION: Apply the user's request ONLY within the masked area of the provided "mask" image. The mask is a separate, transparent image where the painted area indicates the region to be modified. The rest of the original image (person's identity, background, clothing outside the mask) must remain 100% unchanged and perfectly preserved. Seamlessly blend the modified area with the original image, matching lighting, shadows, and textures. User's description for the main image: "${textInput}". User's description for the painted area: "${paintDescription}". ${baseRules}`;
                    if(paintMask) {
                        parts.push({ inlineData: { mimeType: 'image/png', data: paintMask.split(',')[1] }});
                    }
                    break;
            }
            
            parts.push({ text: promptText });

            const modelConfig = { 
                responseModalities: [Modality.IMAGE],
            };
            
            const numToGenerate = numberOfImages > 0 ? numberOfImages : 1;
            const generatedImages: string[] = [];

            for (let i = 0; i < numToGenerate; i++) {
                try {
                    setLoadingMessage(`جاري توليد الصورة ${i + 1} من ${numToGenerate}...`);
                    const response = await ai.models.generateContent({
                        model: 'gemini-2.5-flash-image',
                        contents: { parts: parts },
                        config: modelConfig,
                    });

                    if (response.candidates && response.candidates.length > 0) {
                        const candidate = response.candidates[0];
                        for (const part of candidate.content.parts) {
                            if (part.inlineData) {
                                const newImage = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
                                generatedImages.push(newImage);
                                break;
                            }
                        }
                    }
                } catch (loopErr) {
                    console.error(`Error during image generation #${i + 1}:`, loopErr);
                    const errorMessage = loopErr instanceof Error ? loopErr.message : 'An unknown error occurred';
                    setError(`فشل إنشاء الصورة ${i + 1} من ${numToGenerate}. السبب: ${errorMessage}`);
                    break;
                }
            }

            if (generatedImages.length === 0 && !error) {
                throw new Error("لم يتم العثور على صورة في استجابة النموذج.");
            }
            
            setResultImages(generatedImages);

            // Upscaling Step
            if (isUpscalingEnabled && generatedImages.length > 0) {
                for (let i = 0; i < generatedImages.length; i++) {
                    const imageToUpscale = generatedImages[i];
                    try {
                        setLoadingMessage(`جاري تحسين الصورة ${i + 1} من ${generatedImages.length}...`);
                        const upscalePrompt = `Use the uploaded real human photo as the only reference.
Perform a full upscale and enhancement preserving 100% of the person’s real identity, face details, proportions, and lighting direction.
Sharpen and clarify every micro-detail — skin pores, hair strands, eyelashes, fabric texture, and reflections in the eyes.
Apply a cinematic tone with subtle depth-of-field, rich contrast, and color grading inspired by professional cinema cameras (ARRI Alexa / RED / Sony Venice).
Enhance natural light balance and dynamic range, creating ultra-realistic depth and crisp clarity.
Output as a hyper-realistic, ultra-high-resolution (16K) cinematic portrait with soft bokeh and rich detail.`;

                        const upscaleParts = [
                            { inlineData: { mimeType: 'image/jpeg', data: imageToUpscale.split(',')[1] } },
                            { text: upscalePrompt }
                        ];

                        const upscaleResponse = await ai.models.generateContent({
                            model: 'gemini-2.5-flash-image',
                            contents: { parts: upscaleParts },
                            config: { responseModalities: [Modality.IMAGE] },
                        });

                        let upscaledImageFound = false;
                        if (upscaleResponse.candidates && upscaleResponse.candidates.length > 0) {
                            const candidate = upscaleResponse.candidates[0];
                            for (const part of candidate.content.parts) {
                                if (part.inlineData) {
                                    const upscaledImage = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
                                    setResultImages(currentImages => {
                                        const updatedImages = [...currentImages];
                                        updatedImages[i] = upscaledImage;
                                        return updatedImages;
                                    });
                                    upscaledImageFound = true;
                                    break;
                                }
                            }
                        }
                         if (!upscaledImageFound) {
                             console.warn(`Upscaling for image ${i+1} failed to return an image. Keeping original.`);
                        }
                    } catch (upscaleErr) {
                        console.error(`Error during upscaling image #${i + 1}:`, upscaleErr);
                        const errorMessage = upscaleErr instanceof Error ? upscaleErr.message : 'An unknown error occurred';
                        setError(prev => (prev ? prev + '\n' : '') + `فشل تحسين الصورة ${i + 1}. السبب: ${errorMessage}`);
                    }
                }
            }

        } catch (err) {
            console.error(err);
            if (!error) {
                setError(err instanceof Error ? err.message : 'حدث خطأ غير متوقع.');
            }
        } finally {
            setIsLoading(false);
            setLoadingMessage(null);
        }
    }, [activeFunction, originalImages, clothingItems, sketchImage, styleImages, textInput, aspectRatio, originalImageAspectRatio, backgroundImage, faceReferenceImage, imageGenStyleImage, numberOfImages, backgroundInfluence, error, isUpscalingEnabled]);
    
    const renderFunctionInputs = () => {
        const clothingUploader = (
            <div className="space-y-4">
                <h3 className="text-[#a8c7d8] dark:text-[#f2d58c] text-lg">صور الملابس</h3>
                <ImageUpload
                    id="clothing-upload"
                    onImageUpload={handleMultipleClothingImageUpload}
                    label="رفع صور الملابس (يمكن اختيار أكثر من صورة)"
                    multiple
                />
                 {clothingItems.length > 0 && (
                     <div className="space-y-3 pt-2 max-h-60 overflow-y-auto pr-2">
                        {clothingItems.map((item) => (
                            <div 
                                key={item.id} 
                                draggable
                                onDragStart={() => handleDragStart(item.id)}
                                onDragOver={(e) => handleDragOver(e, item.id)}
                                onDrop={() => handleDrop(item.id)}
                                onDragEnd={handleDragEnd}
                                onDragLeave={handleDragLeave}
                                className={`p-2 border rounded-xl flex items-center gap-2 transition-all group ${
                                    draggedItemId === item.id ? 'opacity-50 scale-95 shadow-lg' : 'opacity-100'
                                } ${
                                    dragOverItemId === item.id && draggedItemId !== item.id ? 'border-d6b773 ring-2 ring-[#f2d58c]' : 'border-d6b773/30'
                                }`}
                            >
                                <div className="flex-shrink-0 cursor-grab text-gray-400 dark:text-gray-500 group-hover:text-gray-600 dark:group-hover:text-gray-300">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h.01M12 12h.01M19 12h.01M5 6h.01M12 6h.01M19 6h.01M5 18h.01M12 18h.01M19 18h.01" />
                                    </svg>
                                </div>
                                <img src={item.image!} alt={`Clothing item`} className="w-16 h-16 object-contain rounded-md bg-white/10 dark:bg-black/10 flex-shrink-0" />
                                <input
                                    type="text"
                                    value={item.description}
                                    onChange={(e) => handleClothingDescriptionChange(e.target.value, item.id)}
                                    placeholder={`وصف القطعة (اختياري)`}
                                    className="flex-grow bg-white/30 dark:bg-black/30 p-2 rounded-md border border-d6b773/50 focus:ring-[#f2d58c] focus:border-[#f2d58c] text-gray-800 dark:text-gray-200"
                                />
                                <button onClick={() => removeClothingItem(item.id)} className="p-2 rounded-full text-gray-500 hover:bg-red-500/20 hover:text-red-400 transition-colors flex-shrink-0" aria-label={`Remove clothing item`}>
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                        ))}
                     </div>
                )}
            </div>
        );

        const singleImagePreview = (image: string | null, setImage: (img: string | null) => void, label: string) => {
            if (!image) return null;
            return (
                <div className="relative group w-2/3 mx-auto">
                    <img src={image} alt={`${label} Preview`} className="w-full h-auto object-cover rounded-md" />
                    <button 
                        onClick={() => setImage(null)}
                        className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        aria-label={`Remove ${label} image`}
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
            );
        }

        switch (activeFunction) {
            case 'OUTFIT_TRANSFER':
                return <div className="mt-4">{clothingUploader}</div>;
            case 'IMAGE_GENERATION':
                return (
                    <div className="space-y-6 mt-4">
                        {clothingUploader}
                        <div>
                            <h3 className="text-[#a8c7d8] dark:text-[#f2d58c] text-lg mb-4">المكان/الخلفية</h3>
                            {backgroundImage ? (
                                <>
                                    {singleImagePreview(backgroundImage, setBackgroundImage, "background")}
                                    <div className="mt-4 px-2">
                                        <label htmlFor="bg-influence" className="block text-sm text-center text-[#a8c7d8] dark:text-[#f2d58c] mb-2">
                                            كمية التأثير: {backgroundInfluence}%
                                        </label>
                                        <input
                                            id="bg-influence"
                                            type="range"
                                            min="0"
                                            max="100"
                                            step="1"
                                            value={backgroundInfluence}
                                            onChange={(e) => setBackgroundInfluence(Number(e.target.value))}
                                            className="w-full h-2 bg-white/30 dark:bg-black/30 rounded-lg appearance-none cursor-pointer accent-[#d6b773]"
                                        />
                                    </div>
                                </>
                            ) : (
                                <ImageUpload id="bg-upload" onImageUpload={handleBackgroundImageUpload} label="رفع صورة الخلفية" />
                            )}
                        </div>
                        <div>
                            <h3 className="text-[#a8c7d8] dark:text-[#f2d58c] text-lg mb-4">صورة مرجع الوجه</h3>
                             {faceReferenceImage ? singleImagePreview(faceReferenceImage, setFaceReferenceImage, "face reference") : <ImageUpload id="face-ref-upload" onImageUpload={handleFaceReferenceImageUpload} label="رفع صورة للوجه" />}
                        </div>
                        <div>
                            <h3 className="text-[#a8c7d8] dark:text-[#f2d58c] text-lg mb-4">صورة مرجع الأسلوب</h3>
                             {imageGenStyleImage ? singleImagePreview(imageGenStyleImage, setImageGenStyleImage, "style") : <ImageUpload id="style-gen-upload" onImageUpload={handleImageGenStyleImageUpload} label="رفع صورة للأسلوب" />}
                        </div>
                    </div>
                );
            case 'SKETCH_TO_REAL':
                return (
                    <div className="space-y-4 mt-4">
                         {sketchImage ? singleImagePreview(sketchImage, setSketchImage, "sketch") : <ImageUpload id="sketch-upload" onImageUpload={(files: File[]) => handleSketchImageUpload(files)} label="الرسمة (Line-art)" />}
                         <ImageUpload id="style-upload" onImageUpload={(files: File[]) => handleStyleImageUpload(files)} label="صور مرجع الستايل (اختياري)" multiple />
                         {styleImages.length > 0 && (
                            <div className="grid grid-cols-3 gap-2 pt-2">
                                {styleImages.map((img, index) => (
                                    <div key={index} className="relative group">
                                        <img src={img} alt={`Style reference ${index + 1}`} className="w-full h-auto object-cover rounded-md" />
                                        <button 
                                            onClick={() => removeStyleImage(index)}
                                            className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                            aria-label={`Remove style image ${index + 1}`}
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                            </svg>
                                        </button>
                                    </div>
                                ))}
                            </div>
                         )}
                    </div>
                );
            case 'MULTI_ANGLE':
                return (
                    <div className="space-y-4 mt-4">
                        <h3 className="text-[#a8c7d8] dark:text-[#f2d58c] text-lg">اختر زاوية جاهزة (اختياري)</h3>
                        <div className="flex flex-wrap gap-2">
                            {presetAngles.map(angle => (
                                <button
                                    key={angle.id}
                                    onClick={() => {
                                        setTextInput(angle.prompt);
                                        setSelectedAngle(angle.id);
                                    }}
                                    className={`flex-grow p-3 text-sm rounded-xl transition-all duration-300 ease-in-out border ${
                                        selectedAngle === angle.id
                                            ? 'bg-[#d6b773] text-[#1f4b5a] border-transparent shadow-inner scale-95'
                                            : 'bg-white/30 dark:bg-black/30 border-d6b773/50 text-[#1f4b5a] dark:text-[#a8c7d8] hover:bg-white/50 dark:hover:bg-black/50'
                                    }`}
                                >
                                    {angle.label}
                                </button>
                            ))}
                        </div>
                        <p className="text-xs text-center text-gray-500 dark:text-gray-400">
                            أو قم بوصف الزاوية المطلوبة بدقة في خانة الوصف.
                        </p>
                    </div>
                );
            case 'PAINT_EDIT':
            case 'CLOTHING_MASK':
                return null; // No extra inputs needed for these functions
            default:
                return null;
        }
    };
    
    const base64ToBlob = (base64: string, mimeType: string): Blob => {
        const byteCharacters = atob(base64.split(',')[1]);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        return new Blob([byteArray], { type: mimeType });
    };

    const downloadImage = (image: string) => {
        if (!image) return;
        const mimeType = image.split(';')[0].split(':')[1];
        const blob = base64ToBlob(image, mimeType);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ai_image_lab_result_${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const viewFullSize = (image: string) => {
        if (!image) return;
        const mimeType = image.split(';')[0].split(':')[1];
        const blob = base64ToBlob(image, mimeType);
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank');
    };


    return (
        <div className="min-h-screen w-full text-white transition-colors duration-300">
            {/* Background */}
            <div className="fixed inset-0 -z-10 bg-gradient-to-br from-[#f5f8fa] via-[#a8c7d8] to-[#1f4b5a] dark:from-[#10252e] dark:via-[#1f4b5a] dark:to-[#000]"></div>

            <header className="p-4 flex justify-between items-center backdrop-blur-sm bg-white/10 dark:bg-black/10">
                <h1 className="text-2xl font-bold text-[#d6b773] text-shadow-gold">Eliao AI</h1>
                <button onClick={toggleTheme} className="p-2 rounded-full bg-white/20 dark:bg-black/20 hover:bg-white/30 dark:hover:bg-black/30 transition">
                    {theme === 'light' ? <MoonIcon /> : <SunIcon />}
                </button>
            </header>

            <main className="p-4 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left Panel */}
                <Panel className="lg:col-span-4">
                    <h2 className="text-xl font-semibold text-[#d6b773] text-shadow-gold mb-4">
                        {activeFunction === 'CLOTHING_MASK' ? 'الصورة للمعالجة' : 'الصورة الأصلية (الشخص)'}
                    </h2>
                    {originalImages.length === 0 ? (
                        <ImageUpload id="original-image-upload" onImageUpload={(files: File[]) => handleOriginalImagesUpload(files)} label="رفع الصورة الأساسية (يمكن اختيار أكثر من صورة)" multiple />
                    ) : (
                        <div className="bg-white/10 dark:bg-black/20 rounded-xl p-2">
                            <div className="flex items-center gap-2 overflow-x-auto pb-2">
                                {originalImages.map((img, index) => (
                                     <div key={index} className="relative group flex-shrink-0 w-24 h-24">
                                        <img src={img} alt={`Original ${index + 1}`} className="w-full h-full object-cover rounded-md" />
                                        <button
                                            onClick={() => removeOriginalImage(index)}
                                            className="absolute -top-1 -right-1 bg-red-600 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-10 shadow-md"
                                            aria-label={`Remove original image ${index + 1}`}
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                            </svg>
                                        </button>
                                    </div>
                                ))}
                                <input
                                    id="original-image-upload-hidden"
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => {
                                        if (e.target.files) {
                                            handleOriginalImagesUpload(Array.from(e.target.files));
                                        }
                                        if (e.target) { e.target.value = ''; }
                                    }}
                                    className="hidden"
                                    multiple
                                    ref={originalImageInputRef}
                                />
                                <button
                                    onClick={() => originalImageInputRef.current?.click()}
                                    className="flex-shrink-0 w-24 h-24 border-2 border-dashed border-d6b773/50 rounded-md flex items-center justify-center text-d6b773/50 hover:bg-white/20 dark:hover:bg-black/20 hover:border-d6b773 hover:text-d6b773 transition-colors"
                                    aria-label="Add more original images"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v12m6-6H6" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    )}
                    
                    <h2 className="text-xl font-semibold text-[#d6b773] text-shadow-gold mt-6 mb-4">الوظائف</h2>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-2 gap-2">
                        {functionTools.map(tool => (
                             <button
                                key={tool.id}
                                onClick={() => handleFunctionChange(tool.id)}
                                className={`p-3 text-sm rounded-2xl transition-all duration-300 ease-in-out border border-transparent ${activeFunction === tool.id 
                                    ? 'bg-gradient-to-br from-[#1f4b5a] via-[#2b6272] to-[#d6b773] text-white shadow-[0_0_15px_rgba(214,183,115,0.4)] scale-105' 
                                    : 'bg-white/20 dark:bg-black/20 text-[#1f4b5a] dark:text-[#a8c7d8] hover:border-d6b773/50'}`}
                            >
                                {tool.label}
                            </button>
                        ))}
                    </div>
                    {renderFunctionInputs()}
                </Panel>
                
                {/* Center Controls */}
                <div className="lg:col-span-3 flex flex-col gap-4 sticky top-4">
                   <Panel>
                        <h2 className="text-xl font-semibold text-[#d6b773] text-shadow-gold mb-4">الوصف والتعديلات</h2>
                        <textarea
                            value={textInput}
                            onChange={(e) => {
                                setTextInput(e.target.value);
                                setSelectedAngle(null);
                            }}
                            placeholder="اكتب تعليماتك هنا..."
                            rows={8}
                            className="w-full bg-white/30 dark:bg-black/30 p-3 rounded-xl border border-d6b773/50 focus:ring-[#f2d58c] focus:border-[#f2d58c] text-gray-800 dark:text-gray-200"
                        />
                   </Panel>
                    <Panel className="flex flex-col gap-4">
                        <div>
                             <label htmlFor="aspect-ratio" className="block mb-2 text-lg text-[#a8c7d8] dark:text-[#f2d58c]">نسبة الأبعاد</label>
                             <select
                                id="aspect-ratio"
                                value={aspectRatio}
                                onChange={(e) => setAspectRatio(e.target.value)}
                                className="w-full bg-white/30 dark:bg-black/30 p-3 rounded-xl border border-d6b773/50 focus:ring-[#f2d58c] focus:border-[#f2d58c] text-gray-800 dark:text-gray-200"
                             >
                                {aspectRatios.map(ratio => (
                                    <option 
                                        key={ratio.id} 
                                        value={ratio.id}
                                        disabled={ratio.id === 'ORIGINAL' && originalImages.length === 0}
                                    >
                                        {ratio.id === 'ORIGINAL' && originalImageAspectRatio 
                                            ? `${ratio.label} (${originalImageAspectRatio})`
                                            : ratio.label}
                                    </option>
                                ))}
                             </select>
                        </div>
                         <div className="flex items-center justify-between bg-white/30 dark:bg-black/30 p-3 rounded-xl border border-d6b773/50">
                            <label htmlFor="upscaler-toggle" className="text-lg text-[#a8c7d8] dark:text-[#f2d58c] cursor-pointer font-medium">
                                مُحسِّن سينمائي
                            </label>
                            <div className="relative inline-flex items-center cursor-pointer">
                                <input 
                                    type="checkbox" 
                                    id="upscaler-toggle" 
                                    className="sr-only peer" 
                                    checked={isUpscalingEnabled}
                                    onChange={() => setIsUpscalingEnabled(!isUpscalingEnabled)}
                                />
                                <div className="w-11 h-6 bg-gray-400/50 peer-focus:outline-none rounded-full peer dark:bg-gray-700/50 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-[#d6b773]"></div>
                            </div>
                        </div>
                        <div>
                             <label htmlFor="num-images" className="block mb-2 text-lg text-[#a8c7d8] dark:text-[#f2d58c]">عدد النتائج</label>
                             <div className="flex gap-2">
                                {[1, 2, 3, 4].map(num => (
                                    <button
                                        key={num}
                                        onClick={() => setNumberOfImages(num)}
                                        className={`flex-1 p-2 rounded-xl transition-all text-gray-800 dark:text-gray-200 font-semibold border border-d6b773/50 ${
                                            numberOfImages === num
                                                ? 'bg-[#d6b773] text-[#1f4b5a] shadow-inner scale-95'
                                                : 'bg-white/30 dark:bg-black/30 hover:bg-white/50 dark:hover:bg-black/50'
                                        }`}
                                    >
                                        {num}
                                    </button>
                                ))}
                                <input
                                    type="number"
                                    id="num-images"
                                    min="1"
                                    max="8" 
                                    value={numberOfImages}
                                    onChange={(e) => {
                                        const val = parseInt(e.target.value, 10);
                                        if (!isNaN(val) && val > 0 && val <= 8) {
                                            setNumberOfImages(val);
                                        } else if (e.target.value === '') {
                                            setNumberOfImages(1);
                                        }
                                    }}
                                    className="w-20 bg-white/30 dark:bg-black/30 p-2 rounded-xl border border-d6b773/50 focus:ring-[#f2d58c] focus:border-[#f2d58c] text-gray-800 dark:text-gray-200 text-center"
                                />
                            </div>
                        </div>
                        <Button onClick={handleStartExecution} disabled={isLoading}>
                            {isLoading ? 'جاري التنفيذ...' : 'ابدأ التنفيذ'}
                        </Button>
                   </Panel>
                </div>
                
                {/* Right Panel */}
                { activeFunction === 'PAINT_EDIT' ? (
                     <div className="lg:col-span-5">
                        <DrawWorkspace 
                            ref={drawWorkspaceRef}
                            imageSrc={originalImages.length > 0 ? originalImages[0] : null} 
                        />
                     </div>
                ) : (
                    <Panel className="lg:col-span-5 relative">
                        <h2 className="text-xl font-semibold text-[#d6b773] text-shadow-gold mb-4">
                            نتائج التعديل
                        </h2>
                        <div className="aspect-square bg-white/10 dark:bg-black/20 rounded-2xl flex items-center justify-center border-2 border-dashed border-d6b773/30">
                            {error && <div className="text-red-400 p-4 text-center">{error}</div>}
                            
                            {resultImages.length > 0 && (
                                <div className={`w-full h-full p-2 grid gap-2 ${resultImages.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                    {resultImages.map((image, index) => (
                                        <div key={index} className="relative group/image">
                                            <img src={image} alt={`Generated result ${index + 1}`} className="w-full h-full object-contain rounded-xl bg-black/10" />
                                            <div className="absolute inset-0 bg-black/70 opacity-0 group-hover/image:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-4 rounded-xl">
                                                <Button onClick={() => downloadImage(image)} className="w-full text-sm py-2">تحميل</Button>
                                                <Button onClick={() => viewFullSize(image)} className="w-full text-sm py-2 from-gray-600 via-gray-500 to-gray-700 shadow-gray-900/40 hover:shadow-gray-500/40">عرض بالحجم الكامل</Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {!isLoading && resultImages.length === 0 && !error && <div className="text-center text-gray-600 dark:text-gray-400">ستظهر النتيجة هنا</div>}
                        </div>

                        {isLoading && loadingMessage && (
                            <div className="absolute inset-0 bg-black/60 rounded-3xl flex items-center justify-center z-20">
                                <div className="text-white text-center p-4">
                                    <svg className="animate-spin h-8 w-8 text-[#d6b773] mx-auto mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    <p className="text-lg font-semibold">{loadingMessage}</p>
                                </div>
                            </div>
                        )}
                    </Panel>
                 )}
            </main>
        </div>
    );
};

export default App;