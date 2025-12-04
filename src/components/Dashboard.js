'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import io from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import Link from 'next/link';
import { Upload, FileText, Play, CheckCircle, Loader2, History, Sparkles } from 'lucide-react';

let socket;

export default function Dashboard() {
  const router = useRouter();
  const [file, setFile] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');

  useEffect(() => {
    // Initialize socket connection only for starting runs, not for live updates
    const socketInitializer = async () => {
      await fetch('/api/socket');
      
      socket = io({
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        maxReconnectionAttempts: 5,
        timeout: 20000,
        forceNew: true
      });

      socket.on('connect', () => {
        console.log('Dashboard: Connected to socket server');
        setConnectionStatus('connected');
      });

      socket.on('disconnect', () => {
        console.log('Dashboard: Disconnected from socket server');
        setConnectionStatus('disconnected');
      });
    };
    
    socketInitializer();

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, []);



  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type === 'text/csv') {
      setFile(droppedFile);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      alert('Please select a CSV file.');
      return;
    }

    setIsLoading(true);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/runs', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Failed to start run');
      }

      const newRun = await response.json();

      // Start processing the run
      if (socket) {
        socket.emit('start-psi-run', newRun.id);
      }

      // Redirect to the run details page where all live updates are handled
      router.push(`/runs/${newRun.id}`);
      
    } catch (error) {
      console.error('Error submitting file:', error);
      alert('An error occurred. Please check the console.');
      setIsLoading(false);
    }
  };



  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 dark:from-slate-950 dark:via-blue-950/20 dark:to-indigo-950/20">
      <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-8">
        
        {/* Navigation Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">PageSpeed Insights Dashboard</h1>
              <p className="text-sm text-muted-foreground">Analyze website performance at scale</p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <Link href="/history">
              <Button variant="outline" size="sm" className="hover:bg-blue-50 dark:hover:bg-blue-950/20">
                <History className="w-4 h-4 mr-2" />
                View History
              </Button>
            </Link>
          </div>
        </div>

        {/* Hero Upload Section */}
        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-white/80 to-blue-50/80 dark:from-slate-900/80 dark:to-blue-950/40 backdrop-blur-sm shadow-2xl">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-500/5 to-indigo-500/5"></div>
          <CardHeader className="relative text-center pb-6">
            <div className="mx-auto w-20 h-20 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-3xl flex items-center justify-center mb-6 shadow-2xl transform hover:scale-105 transition-transform duration-300">
              <Upload className="w-10 h-10 text-white" />
            </div>
            <CardTitle className="text-3xl font-bold bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent mb-2">
              Start a New PSI Analysis
            </CardTitle>
            <CardDescription className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Upload a CSV file with website URLs and get comprehensive PageSpeed Insights with detailed performance metrics
            </CardDescription>
          </CardHeader>
          <CardContent className="relative">
            <form onSubmit={handleSubmit} className="space-y-8">
              {/* Enhanced Upload Area */}
              <div 
                className={`relative transition-all duration-300 ${
                  isDragOver 
                    ? 'scale-105 bg-blue-50 dark:bg-blue-950/20 border-blue-300 dark:border-blue-700' 
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                                 <div className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-12 text-center transition-all duration-300 hover:border-blue-400 dark:hover:border-blue-600">
                   <div className={`transition-transform duration-300 ${isDragOver ? 'scale-110' : ''}`}>
                     <FileText className="w-16 h-16 text-muted-foreground mx-auto mb-6" />
                     <div className="space-y-6">
                       <div>
                         <h3 className="text-xl font-semibold text-foreground mb-2">
                           {isDragOver ? 'Drop your CSV file here' : 'Choose your CSV file'}
                         </h3>
                         <p className="text-muted-foreground mb-4">
                           Drag and drop your file here, or click to browse
                         </p>
                       </div>
                      
                      <div className="flex justify-center">
                        <label className={`cursor-pointer ${isLoading ? 'pointer-events-none opacity-50' : ''}`}>
                          <input
                            type="file"
                            accept=".csv"
                            onChange={handleFileChange}
                            disabled={isLoading}
                            className="hidden"
                          />
                          <div className="py-3 px-6 bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white text-sm font-semibold rounded-full shadow-lg transition-all duration-200 hover:shadow-xl">
                            Choose File
                          </div>
                        </label>
                      </div>
                      
                                             {file && (
                         <div className="mt-6 p-4 bg-green-50 dark:bg-green-950/20 rounded-xl border border-green-200 dark:border-green-800 animate-in slide-in-from-bottom-2 max-w-md mx-auto">
                           <div className="flex items-center justify-center space-x-2">
                             <CheckCircle className="w-5 h-5 text-green-600" />
                             <span className="text-sm font-medium text-green-700 dark:text-green-300">
                               {file.name} selected
                             </span>
                           </div>
                         </div>
                       )}
                    </div>
                  </div>
                </div>
              </div>
              
              {/* Action Buttons */}
              <div className="flex justify-center space-x-4">
                <Button 
                  type="submit" 
                  disabled={isLoading || !file}
                  size="lg"
                  className="px-12 py-4 text-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-2xl hover:shadow-blue-500/25 transform hover:scale-105 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-6 h-6 mr-3 animate-spin" />
                      Processing Analysis...
                    </>
                  ) : (
                    <>
                      <Play className="w-6 h-6 mr-3" />
                      Start Analysis
                    </>
                  )}
                </Button>
                

              </div>
            </form>
          </CardContent>
        </Card>


      </div>
    </div>
  );
} 