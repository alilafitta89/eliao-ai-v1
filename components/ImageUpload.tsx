import React, { useState, useRef } from 'react';

interface ImageUploadProps {
    id: string;
    onImageUpload: (files: File[]) => void;
    label: string;
    multiple?: boolean;
}

const ImageUpload: React.FC<ImageUploadProps> = ({ id, onImageUpload, label, multiple = false }) => {
    const [previews, setPreviews] = useState<string[]>([]);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (files) {
            const fileArray = Array.from(files);
            onImageUpload(fileArray);

            const newPreviews: string[] = [];
            let loadedCount = 0;
            if (fileArray.length === 0) {
                setPreviews([]);
                return;
            }

            fileArray.forEach(file => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    newPreviews.push(reader.result as string);
                    loadedCount++;
                    if (loadedCount === fileArray.length) {
                        setPreviews(newPreviews);
                    }
                };
                // FIX: Added type check to fix "Argument of type 'unknown' is not assignable to parameter of type 'Blob'" error.
                if (file instanceof Blob) {
                    reader.readAsDataURL(file);
                }
            });
        }
    };

    const handleClick = () => {
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
        fileInputRef.current?.click();
    };

    return (
        <div>
            <input
                id={id}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                ref={fileInputRef}
                multiple={multiple}
            />
            <button
                onClick={handleClick}
                className="w-full min-h-[12rem] h-auto border-2 border-dashed border-d6b773/50 rounded-2xl flex flex-col items-center justify-center text-center p-4 hover:bg-white/20 dark:hover:bg-black/20 transition"
            >
                {previews.length > 0 && (
                    <div className="flex flex-wrap justify-center items-center gap-3 p-2 max-h-52 overflow-y-auto mb-4">
                        {previews.map((src, index) => (
                            <img key={index} src={src} alt={`Preview ${index + 1}`} className="max-h-24 object-contain rounded-lg" />
                        ))}
                    </div>
                )}
                <div className="text-gray-600 dark:text-gray-300">
                    {previews.length === 0 && (
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 mx-auto mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                        </svg>
                    )}
                    <span className="text-sm">{label}</span>
                </div>
            </button>
        </div>
    );
};

export default ImageUpload;