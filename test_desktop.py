import os
import subprocess
import sys
import tempfile
import unittest
import httpx

class DesktopTest(unittest.TestCase):
    def test_service(self):
        with tempfile.TemporaryDirectory() as folder:
            with subprocess.Popen(([os.environ["STUDIO_SERVICE"]] if "STUDIO_SERVICE" in os.environ else [sys.executable,"desktop.py"])+[folder],stdin=subprocess.PIPE,stdout=subprocess.PIPE) as proc:
                try:
                    port,token=proc.stdout.readline().decode().strip().split()
                    url="http://127.0.0.1:"+port+"/api/workspace"
                    with httpx.Client(trust_env=False) as client:
                        self.assertEqual(client.get(url).status_code,403)
                        headers={"Authorization":"Bearer "+token,"Origin":"tauri://localhost"}
                        data={"items":[],"demo":False}
                        res=client.put(url+"?revision=0",headers=headers,json=data)
                        self.assertEqual(res.status_code,200)
                        self.assertEqual(res.headers["access-control-allow-origin"],"tauri://localhost")
                        self.assertEqual(client.get(url,headers=headers).json()["items"],[])
                finally:
                    proc.stdin.close()
                    proc.wait(timeout=6)
                    self.assertEqual(proc.returncode,0)
